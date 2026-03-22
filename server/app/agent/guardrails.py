import re

ALLOWED_TABLES = {
    "billing_document_cancellations",
    "billing_document_headers",
    "billing_document_items",
    "business_partner_addresses",
    "business_partners",
    "customer_company_assignments",
    "customer_sales_area_assignments",
    "journal_entry_items",
    "outbound_delivery_headers",
    "outbound_delivery_items",
    "payments",
    "plants",
    "product_descriptions",
    "product_plants",
    "product_storage_locations",
    "products",
    "sales_order_headers",
    "sales_order_items",
    "sales_order_schedule_lines",
}

_BLOCKED_PATTERNS = [
    re.compile(r"\bATTACH\b", re.IGNORECASE),
    re.compile(r"\bload_extension\b", re.IGNORECASE),
    re.compile(r"\bPRAGMA\b", re.IGNORECASE),
    re.compile(r"\bDROP\b", re.IGNORECASE),
    re.compile(r"\bALTER\b", re.IGNORECASE),
    re.compile(r"\bCREATE\b", re.IGNORECASE),
    re.compile(r"\bINSERT\b", re.IGNORECASE),
    re.compile(r"\bUPDATE\b", re.IGNORECASE),
    re.compile(r"\bDELETE\b", re.IGNORECASE),
    re.compile(r"\bTRUNCATE\b", re.IGNORECASE),
]


class SQLValidationError(Exception):
    pass


_TABLE_REFERENCE_PATTERN = re.compile(
    r'(?:FROM|JOIN|INTO|UPDATE|TABLE)\s+["\']?(\w+)["\']?', re.IGNORECASE
)


def validate_sql(query: str) -> str:
    query = query.strip().rstrip(";").strip()

    if ";" in query:
        raise SQLValidationError("Multi-statement queries are not allowed")

    upper = query.upper()
    if not (upper.startswith("SELECT") or upper.startswith("WITH")):
        raise SQLValidationError("Only SELECT statements (including CTEs) are allowed")

    for pattern in _BLOCKED_PATTERNS:
        if pattern.search(query):
            raise SQLValidationError(f"Blocked SQL keyword detected: {pattern.pattern}")

    referenced_tables = {
        m.group(1).lower() for m in _TABLE_REFERENCE_PATTERN.finditer(query)
    }
    disallowed = referenced_tables - ALLOWED_TABLES
    if disallowed:
        raise SQLValidationError(f"Query references disallowed tables: {disallowed}")

    return query
