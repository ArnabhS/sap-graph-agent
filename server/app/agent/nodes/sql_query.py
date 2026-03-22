import asyncio
import logging
import sqlite3
from concurrent.futures import ThreadPoolExecutor

from langchain_core.messages import HumanMessage, SystemMessage

from app.agent.guardrails import SQLValidationError, validate_sql
from app.agent.state import AgentState
from app.core.database import get_read_connection
from app.core.settings import settings
from app.llm.client import create_llm

logger = logging.getLogger(__name__)

_sql_executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="sql")

SCHEMA_DESCRIPTION = """You have access to a SQLite database with SAP Order-to-Cash data. Here are the tables and their columns:

-- Core O2C flow tables:
sales_order_headers(salesOrder TEXT PK, salesOrderType, salesOrganization, distributionChannel, organizationDivision, salesGroup, salesOffice, soldToParty FK→business_partners.businessPartner, creationDate, createdByUser, lastChangeDateTime, totalNetAmount REAL, overallDeliveryStatus, overallOrdReltdBillgStatus, overallSdDocReferenceStatus, transactionCurrency, pricingDate, requestedDeliveryDate, headerBillingBlockReason, deliveryBlockReason, incotermsClassification, incotermsLocation1, customerPaymentTerms, totalCreditCheckStatus)

sales_order_items(salesOrder TEXT FK→sales_order_headers, salesOrderItem TEXT, salesOrderItemCategory, material FK→products.product, requestedQuantity REAL, requestedQuantityUnit, transactionCurrency, netAmount REAL, materialGroup, productionPlant FK→plants.plant, storageLocation, salesDocumentRjcnReason, itemBillingBlockReason) -- PK: (salesOrder, salesOrderItem)

sales_order_schedule_lines(salesOrder, salesOrderItem, scheduleLine, confirmedDeliveryDate, orderQuantityUnit, confdOrderQtyByMatlAvailCheck REAL) -- PK: (salesOrder, salesOrderItem, scheduleLine)

outbound_delivery_headers(deliveryDocument TEXT PK, actualGoodsMovementDate, creationDate, deliveryBlockReason, hdrGeneralIncompletionStatus, headerBillingBlockReason, lastChangeDate, overallGoodsMovementStatus, overallPickingStatus, overallProofOfDeliveryStatus, shippingPoint)

outbound_delivery_items(deliveryDocument FK→outbound_delivery_headers, deliveryDocumentItem TEXT, actualDeliveryQuantity REAL, batch, deliveryQuantityUnit, itemBillingBlockReason, lastChangeDate, plant FK→plants.plant, referenceSdDocument FK→sales_order_headers.salesOrder, referenceSdDocumentItem, storageLocation) -- PK: (deliveryDocument, deliveryDocumentItem)

billing_document_headers(billingDocument TEXT PK, billingDocumentType, creationDate, billingDocumentDate, billingDocumentIsCancelled INTEGER, cancelledBillingDocument, totalNetAmount REAL, transactionCurrency, companyCode, fiscalYear, accountingDocument FK→journal_entry_items.accountingDocument, soldToParty FK→business_partners.businessPartner)

billing_document_items(billingDocument FK→billing_document_headers, billingDocumentItem TEXT, material FK→products.product, billingQuantity REAL, billingQuantityUnit, netAmount REAL, transactionCurrency, referenceSdDocument FK→outbound_delivery_items.deliveryDocument, referenceSdDocumentItem) -- PK: (billingDocument, billingDocumentItem)

billing_document_cancellations(billingDocument TEXT PK, billingDocumentType, creationDate, billingDocumentDate, billingDocumentIsCancelled INTEGER, cancelledBillingDocument, totalNetAmount REAL, transactionCurrency, companyCode, fiscalYear, accountingDocument, soldToParty)

journal_entry_items(companyCode, fiscalYear, accountingDocument TEXT, glAccount, referenceDocument, costCenter, profitCenter, transactionCurrency, amountInTransactionCurrency REAL, companyCodeCurrency, amountInCompanyCodeCurrency REAL, postingDate, documentDate, accountingDocumentType, accountingDocumentItem)

payments(companyCode, fiscalYear, accountingDocument, accountingDocumentItem, clearingDate, clearingAccountingDocument, clearingDocFiscalYear, amountInTransactionCurrency REAL, transactionCurrency) -- PK: (companyCode, fiscalYear, accountingDocument, accountingDocumentItem)

-- Master data tables:
business_partners(businessPartner TEXT PK, customer, businessPartnerCategory, businessPartnerFullName, businessPartnerGrouping, businessPartnerName, correspondenceLanguage, createdByUser, creationDate, firstName, formOfAddress, industry, lastChangeDate)

business_partner_addresses(businessPartner FK→business_partners, addressId, validityStartDate, validityEndDate, cityName, country, postalCode, streetName)

customer_company_assignments(customer FK→business_partners.customer, companyCode, paymentTerms, reconciliationAccount)

customer_sales_area_assignments(customer FK→business_partners.customer, salesOrganization, distributionChannel, division, currency, customerPaymentTerms, deliveryPriority, incotermsClassification)

plants(plant TEXT PK, plantName, valuationArea, plantCustomer, plantSupplier, factoryCalendar, salesOrganization, distributionChannel)

products(product TEXT PK, productType, crossPlantStatus, creationDate, createdByUser, lastChangeDate, isMarkedForDeletion)

product_descriptions(product FK→products, language, productDescription) -- PK: (product, language)

product_plants(product FK→products, plant FK→plants) -- PK: (product, plant)

product_storage_locations(product FK→products, plant FK→plants, storageLocation) -- PK: (product, plant, storageLocation)

RULES:
- Generate ONLY a single SELECT statement
- Do NOT use semicolons
- Use table and column names exactly as shown above (camelCase columns)
- For text comparisons, SAP IDs are case-sensitive
- Return only the SQL query, no explanation"""


def _execute_sql(sql: str, max_rows: int) -> list[dict]:
    """Run SQL in a thread — called via run_in_executor for non-blocking execution."""
    conn = get_read_connection()
    try:
        cursor = conn.execute(sql)
        columns = [desc[0] for desc in cursor.description] if cursor.description else []
        rows = cursor.fetchmany(max_rows)
        return [dict(zip(columns, row)) for row in rows]
    finally:
        conn.close()


async def sql_query_node(state: AgentState) -> dict:
    llm = create_llm(model=state.get("model"))

    history_context = ""
    if state.get("conversation_history"):
        recent = state["conversation_history"][-6:]
        history_context = "\n\nRecent conversation:\n" + "\n".join(
            f"{'User' if m['role'] == 'user' else 'Assistant'}: {m['content']}" for m in recent
        )

    messages = [
        SystemMessage(content=SCHEMA_DESCRIPTION),
        HumanMessage(content=f"Generate a SQL query for: {state['user_query']}{history_context}"),
    ]

    response = await llm.ainvoke(messages)
    raw_sql = response.content.strip()

    if raw_sql.startswith("```"):
        lines = raw_sql.split("\n")
        raw_sql = "\n".join(lines[1:-1] if lines[-1].strip() == "```" else lines[1:])

    try:
        sql = validate_sql(raw_sql)
    except SQLValidationError as e:
        return {"error": f"SQL validation failed: {e}", "sql_query": raw_sql}

    try:
        results = await asyncio.wait_for(
            asyncio.get_event_loop().run_in_executor(
                _sql_executor, _execute_sql, sql, settings.sql_max_rows
            ),
            timeout=settings.sql_timeout,
        )
        return {"sql_query": sql, "sql_results": results}
    except asyncio.TimeoutError:
        return {"error": "The query was too complex. Try narrowing your question.", "sql_query": sql}
    except sqlite3.Error as e:
        error_msg = str(e)
        logger.warning("SQL execution failed: %s — retrying with error context", error_msg)
        retry_messages = [
            SystemMessage(content=SCHEMA_DESCRIPTION),
            HumanMessage(
                content=f"The following SQL failed with error: {error_msg}\nOriginal SQL: {sql}\n\nFix the SQL for this question: {state['user_query']}"
            ),
        ]
        retry_response = await llm.ainvoke(retry_messages)
        retry_sql = retry_response.content.strip()
        if retry_sql.startswith("```"):
            lines = retry_sql.split("\n")
            retry_sql = "\n".join(lines[1:-1] if lines[-1].strip() == "```" else lines[1:])

        try:
            retry_sql = validate_sql(retry_sql)
            results = await asyncio.wait_for(
                asyncio.get_event_loop().run_in_executor(
                    _sql_executor, _execute_sql, retry_sql, settings.sql_max_rows
                ),
                timeout=settings.sql_timeout,
            )
            return {"sql_query": retry_sql, "sql_results": results}
        except Exception as retry_err:
            return {"error": f"SQL query failed after retry: {retry_err}", "sql_query": retry_sql}
