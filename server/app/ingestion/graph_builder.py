import json
import logging
import sqlite3

import networkx as nx

from app.graph.models import EdgeType, NodeType, NODE_PREFIX

logger = logging.getLogger(__name__)

GRAPH_EXCLUDED_TABLES = {"product_storage_locations", "product_plants"}


def _row_to_dict(row: sqlite3.Row) -> dict:
    d = {}
    for key in row.keys():
        val = row[key]
        if isinstance(val, str) and val.startswith(("{", "[")):
            try:
                val = json.loads(val)
            except json.JSONDecodeError:
                pass
        d[key] = val
    return d


def _make_node_id(prefix: str, *key_parts) -> str:
    key = "-".join(str(p) for p in key_parts)
    return f"{prefix}:{key}"


def _add_nodes(
    G: nx.DiGraph,
    conn: sqlite3.Connection,
    table: str,
    node_type: NodeType,
    pk_fields: list[str],
):
    prefix = NODE_PREFIX[node_type]
    cur = conn.execute(f'SELECT * FROM "{table}"')
    count = 0
    for row in cur:
        data = _row_to_dict(row)
        pk_vals = [data[f] for f in pk_fields]
        node_id = _make_node_id(prefix, *pk_vals)
        G.add_node(node_id, type=node_type.value, **data)
        count += 1
    logger.info("Added %d %s nodes", count, node_type.value)


def _add_edges_by_fk(
    G: nx.DiGraph,
    conn: sqlite3.Connection,
    source_table: str,
    source_type: NodeType,
    source_pk: list[str],
    target_type: NodeType,
    fk_mapping: dict[str, str],
    edge_type: EdgeType,
):
    source_prefix = NODE_PREFIX[source_type]
    target_prefix = NODE_PREFIX[target_type]
    cur = conn.execute(f'SELECT * FROM "{source_table}"')
    count = 0
    for row in cur:
        data = _row_to_dict(row)
        source_pk_vals = [data[f] for f in source_pk]
        source_id = _make_node_id(source_prefix, *source_pk_vals)

        target_pk_vals = [data.get(fk) for fk in fk_mapping.keys()]
        if any(v is None or v == "" for v in target_pk_vals):
            continue
        target_id = _make_node_id(target_prefix, *target_pk_vals)

        if source_id in G and target_id in G:
            G.add_edge(source_id, target_id, type=edge_type.value)
            count += 1
    logger.info("Added %d %s edges", count, edge_type.value)


def build_graph(conn: sqlite3.Connection) -> nx.DiGraph:
    conn.row_factory = sqlite3.Row
    G = nx.DiGraph()

    _add_nodes(G, conn, "sales_order_headers", NodeType.SALES_ORDER, ["salesOrder"])
    _add_nodes(G, conn, "sales_order_items", NodeType.SALES_ORDER_ITEM, ["salesOrder", "salesOrderItem"])
    _add_nodes(G, conn, "outbound_delivery_headers", NodeType.DELIVERY, ["deliveryDocument"])
    _add_nodes(G, conn, "outbound_delivery_items", NodeType.DELIVERY_ITEM, ["deliveryDocument", "deliveryDocumentItem"])
    _add_nodes(G, conn, "billing_document_headers", NodeType.BILLING_DOCUMENT, ["billingDocument"])
    _add_nodes(G, conn, "billing_document_items", NodeType.BILLING_DOCUMENT_ITEM, ["billingDocument", "billingDocumentItem"])
    _add_nodes(G, conn, "journal_entry_items", NodeType.JOURNAL_ENTRY, ["accountingDocument", "accountingDocumentItem"])
    _add_nodes(G, conn, "payments", NodeType.PAYMENT, ["companyCode", "fiscalYear", "accountingDocument", "accountingDocumentItem"])
    _add_nodes(G, conn, "business_partners", NodeType.CUSTOMER, ["businessPartner"])
    _add_nodes(G, conn, "products", NodeType.PRODUCT, ["product"])
    _add_nodes(G, conn, "plants", NodeType.PLANT, ["plant"])

    # SalesOrder → SO_HAS_ITEM → SalesOrderItem
    _add_edges_by_fk(
        G, conn, "sales_order_items", NodeType.SALES_ORDER_ITEM, ["salesOrder", "salesOrderItem"],
        NodeType.SALES_ORDER, {"salesOrder": "salesOrder"}, EdgeType.SO_HAS_ITEM,
    )

    # Delivery → DEL_HAS_ITEM → DeliveryItem
    _add_edges_by_fk(
        G, conn, "outbound_delivery_items", NodeType.DELIVERY_ITEM, ["deliveryDocument", "deliveryDocumentItem"],
        NodeType.DELIVERY, {"deliveryDocument": "deliveryDocument"}, EdgeType.DEL_HAS_ITEM,
    )

    # BillingDocument → BILL_HAS_ITEM → BillingDocumentItem
    _add_edges_by_fk(
        G, conn, "billing_document_items", NodeType.BILLING_DOCUMENT_ITEM, ["billingDocument", "billingDocumentItem"],
        NodeType.BILLING_DOCUMENT, {"billingDocument": "billingDocument"}, EdgeType.BILL_HAS_ITEM,
    )

    # SalesOrderItem → DELIVERED_BY → DeliveryItem
    # delivery_item.referenceSdDocument = salesOrder, referenceSdDocumentItem = salesOrderItem (may be zero-padded)
    cur = conn.execute("SELECT * FROM outbound_delivery_items")
    del_by_count = 0
    for row in cur:
        data = _row_to_dict(row)
        ref_doc = data.get("referenceSdDocument", "")
        ref_item = data.get("referenceSdDocumentItem", "")
        if not ref_doc or not ref_item:
            continue
        ref_item_stripped = ref_item.lstrip("0") or "0"
        soi_id = _make_node_id("SOI", ref_doc, ref_item_stripped)
        deli_id = _make_node_id("DELI", data["deliveryDocument"], data["deliveryDocumentItem"])
        if soi_id in G and deli_id in G:
            G.add_edge(soi_id, deli_id, type=EdgeType.DELIVERED_BY.value)
            del_by_count += 1
        else:
            soi_id_padded = _make_node_id("SOI", ref_doc, ref_item)
            if soi_id_padded in G and deli_id in G:
                G.add_edge(soi_id_padded, deli_id, type=EdgeType.DELIVERED_BY.value)
                del_by_count += 1
    logger.info("Added %d DELIVERED_BY edges", del_by_count)

    # DeliveryItem → BILLED_BY → BillingDocumentItem
    cur = conn.execute("SELECT * FROM billing_document_items")
    billed_count = 0
    for row in cur:
        data = _row_to_dict(row)
        ref_doc = data.get("referenceSdDocument", "")
        ref_item = data.get("referenceSdDocumentItem", "")
        if not ref_doc or not ref_item:
            continue
        deli_id = _make_node_id("DELI", ref_doc, ref_item)
        billi_id = _make_node_id("BILLI", data["billingDocument"], data["billingDocumentItem"])
        if deli_id in G and billi_id in G:
            G.add_edge(deli_id, billi_id, type=EdgeType.BILLED_BY.value)
            billed_count += 1
        else:
            ref_item_padded = ref_item.zfill(6)
            deli_id_padded = _make_node_id("DELI", ref_doc, ref_item_padded)
            if deli_id_padded in G and billi_id in G:
                G.add_edge(deli_id_padded, billi_id, type=EdgeType.BILLED_BY.value)
                billed_count += 1
    logger.info("Added %d BILLED_BY edges", billed_count)

    # BillingDocument → POSTED_AS → JournalEntry
    # JournalEntry has composite PK — build lookup: accountingDocument → list of JE node IDs
    je_by_acct_doc: dict[str, list[str]] = {}
    for nid, data in G.nodes(data=True):
        if data.get("type") == NodeType.JOURNAL_ENTRY.value:
            acct_doc = data.get("accountingDocument", "")
            if acct_doc:
                je_by_acct_doc.setdefault(acct_doc, []).append(nid)

    cur = conn.execute("SELECT billingDocument, accountingDocument FROM billing_document_headers WHERE accountingDocument != ''")
    posted_count = 0
    for row in cur:
        bill_id = _make_node_id("BILL", row["billingDocument"])
        if bill_id not in G:
            continue
        for je_id in je_by_acct_doc.get(row["accountingDocument"], []):
            G.add_edge(bill_id, je_id, type=EdgeType.POSTED_AS.value)
            posted_count += 1
    logger.info("Added %d POSTED_AS edges", posted_count)

    # JournalEntry → CLEARED_BY → Payment
    cur = conn.execute("""
        SELECT p.companyCode, p.fiscalYear, p.accountingDocument, p.accountingDocumentItem,
               p.clearingAccountingDocument
        FROM payments p WHERE p.clearingAccountingDocument != ''
    """)
    cleared_count = 0
    for row in cur:
        pay_id = _make_node_id("PAY", row["companyCode"], row["fiscalYear"], row["accountingDocument"], row["accountingDocumentItem"])
        if pay_id not in G:
            continue
        for je_id in je_by_acct_doc.get(row["clearingAccountingDocument"], []):
            G.add_edge(je_id, pay_id, type=EdgeType.CLEARED_BY.value)
            cleared_count += 1
    logger.info("Added %d CLEARED_BY edges", cleared_count)

    # SalesOrder → SOLD_TO → Customer
    # soldToParty may be customer number; businessPartner is the graph key — resolve via lookup
    cust_to_bp: dict[str, str] = {}
    cur = conn.execute("SELECT businessPartner, customer FROM business_partners WHERE customer != ''")
    for row in cur:
        cust_to_bp[row["customer"]] = row["businessPartner"]

    cur = conn.execute("SELECT salesOrder, soldToParty FROM sales_order_headers WHERE soldToParty != ''")
    sold_count = 0
    for row in cur:
        so_id = _make_node_id("SO", row["salesOrder"])
        bp = cust_to_bp.get(row["soldToParty"], row["soldToParty"])
        cust_id = _make_node_id("CUST", bp)
        if so_id in G and cust_id in G:
            G.add_edge(so_id, cust_id, type=EdgeType.SOLD_TO.value)
            sold_count += 1
    logger.info("Added %d SOLD_TO edges", sold_count)

    # SalesOrderItem → CONTAINS_PRODUCT → Product
    cur = conn.execute("SELECT salesOrder, salesOrderItem, material FROM sales_order_items WHERE material != ''")
    prod_count = 0
    for row in cur:
        soi_id = _make_node_id("SOI", row["salesOrder"], row["salesOrderItem"])
        prod_id = _make_node_id("PROD", row["material"])
        if soi_id in G and prod_id in G:
            G.add_edge(soi_id, prod_id, type=EdgeType.CONTAINS_PRODUCT.value)
            prod_count += 1
    logger.info("Added %d CONTAINS_PRODUCT edges", prod_count)

    # DeliveryItem → SHIPPED_FROM → Plant
    cur = conn.execute("SELECT deliveryDocument, deliveryDocumentItem, plant FROM outbound_delivery_items WHERE plant != ''")
    ship_count = 0
    for row in cur:
        deli_id = _make_node_id("DELI", row["deliveryDocument"], row["deliveryDocumentItem"])
        plant_id = _make_node_id("PLANT", row["plant"])
        if deli_id in G and plant_id in G:
            G.add_edge(deli_id, plant_id, type=EdgeType.SHIPPED_FROM.value)
            ship_count += 1
    logger.info("Added %d SHIPPED_FROM edges", ship_count)

    logger.info("Graph built: %d nodes, %d edges", G.number_of_nodes(), G.number_of_edges())
    return G
