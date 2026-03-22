from enum import Enum


class NodeType(str, Enum):
    SALES_ORDER = "SalesOrder"
    SALES_ORDER_ITEM = "SalesOrderItem"
    DELIVERY = "Delivery"
    DELIVERY_ITEM = "DeliveryItem"
    BILLING_DOCUMENT = "BillingDocument"
    BILLING_DOCUMENT_ITEM = "BillingDocumentItem"
    JOURNAL_ENTRY = "JournalEntry"
    PAYMENT = "Payment"
    CUSTOMER = "Customer"
    PRODUCT = "Product"
    PLANT = "Plant"


class EdgeType(str, Enum):
    SO_HAS_ITEM = "SO_HAS_ITEM"
    DEL_HAS_ITEM = "DEL_HAS_ITEM"
    BILL_HAS_ITEM = "BILL_HAS_ITEM"
    DELIVERED_BY = "DELIVERED_BY"
    BILLED_BY = "BILLED_BY"
    POSTED_AS = "POSTED_AS"
    CLEARED_BY = "CLEARED_BY"
    SOLD_TO = "SOLD_TO"
    CONTAINS_PRODUCT = "CONTAINS_PRODUCT"
    SHIPPED_FROM = "SHIPPED_FROM"


NODE_PREFIX = {
    NodeType.SALES_ORDER: "SO",
    NodeType.SALES_ORDER_ITEM: "SOI",
    NodeType.DELIVERY: "DEL",
    NodeType.DELIVERY_ITEM: "DELI",
    NodeType.BILLING_DOCUMENT: "BILL",
    NodeType.BILLING_DOCUMENT_ITEM: "BILLI",
    NodeType.JOURNAL_ENTRY: "JE",
    NodeType.PAYMENT: "PAY",
    NodeType.CUSTOMER: "CUST",
    NodeType.PRODUCT: "PROD",
    NodeType.PLANT: "PLANT",
}

NODE_COLORS = {
    NodeType.SALES_ORDER: "#3b82f6",
    NodeType.SALES_ORDER_ITEM: "#60a5fa",
    NodeType.DELIVERY: "#22c55e",
    NodeType.DELIVERY_ITEM: "#4ade80",
    NodeType.BILLING_DOCUMENT: "#f97316",
    NodeType.BILLING_DOCUMENT_ITEM: "#fb923c",
    NodeType.JOURNAL_ENTRY: "#8b5cf6",
    NodeType.PAYMENT: "#a855f7",
    NodeType.CUSTOMER: "#ef4444",
    NodeType.PRODUCT: "#14b8a6",
    NodeType.PLANT: "#f59e0b",
}
