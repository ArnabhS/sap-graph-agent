from fastapi import APIRouter

from app.core.database import get_read_connection
from app.graph.manager import GraphManager
from app.graph.models import NODE_COLORS, NodeType
from app.llm.client import AVAILABLE_MODELS

router = APIRouter(prefix="/api")


@router.get("/health")
async def health():
    return {"status": "ok"}


@router.get("/models")
async def list_models():
    return {
        "models": [
            {"id": model_id, "name": name} for model_id, name in AVAILABLE_MODELS.items()
        ]
    }


@router.get("/graph/summary")
async def graph_summary():
    summary = GraphManager.get_summary()
    type_nodes = []
    for node_type_str, count in summary["node_types"].items():
        try:
            nt = NodeType(node_type_str)
            color = NODE_COLORS.get(nt, "#888888")
        except ValueError:
            color = "#888888"
        type_nodes.append({"id": f"TYPE:{node_type_str}", "type": node_type_str, "count": count, "color": color})

    type_edges = []
    for edge_type, count in summary["edge_types"].items():
        source_target = _edge_type_to_node_types(edge_type)
        if source_target:
            src, tgt = source_target
            type_edges.append({
                "source": f"TYPE:{src}",
                "target": f"TYPE:{tgt}",
                "type": edge_type,
                "count": count,
            })

    return {"nodes": type_nodes, "edges": type_edges, "total_nodes": summary["total_nodes"], "total_edges": summary["total_edges"]}


def _edge_type_to_node_types(edge_type: str) -> tuple[str, str] | None:
    mapping = {
        "SO_HAS_ITEM": ("SalesOrder", "SalesOrderItem"),
        "DEL_HAS_ITEM": ("Delivery", "DeliveryItem"),
        "BILL_HAS_ITEM": ("BillingDocument", "BillingDocumentItem"),
        "DELIVERED_BY": ("SalesOrderItem", "DeliveryItem"),
        "BILLED_BY": ("DeliveryItem", "BillingDocumentItem"),
        "POSTED_AS": ("BillingDocument", "JournalEntry"),
        "CLEARED_BY": ("JournalEntry", "Payment"),
        "SOLD_TO": ("SalesOrder", "Customer"),
        "CONTAINS_PRODUCT": ("SalesOrderItem", "Product"),
        "SHIPPED_FROM": ("DeliveryItem", "Plant"),
    }
    return mapping.get(edge_type)


@router.get("/graph/nodes")
async def graph_nodes(type: str, limit: int = 50, offset: int = 0):
    nodes = GraphManager.get_nodes_by_type(type, limit=limit, offset=offset)
    sanitized = []
    for n in nodes:
        sanitized.append({"id": n["id"], "type": n.get("type", ""), "label": n["id"]})
    return {"nodes": sanitized, "count": len(sanitized)}


@router.get("/graph/node/{node_id:path}/neighbors")
async def graph_node_neighbors(node_id: str):
    neighbors = GraphManager.get_neighbors(node_id)
    return {"node_id": node_id, "neighbors": neighbors, "count": len(neighbors)}


@router.get("/graph/node/{node_id:path}")
async def graph_node(node_id: str):
    node = GraphManager.get_node(node_id)
    if node is None:
        return {"error": f"Node {node_id} not found"}
    return node


@router.get("/schema")
async def schema():
    conn = get_read_connection()
    try:
        cur = conn.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
        tables = {}
        for row in cur:
            table_name = row["name"]
            col_cur = conn.execute(f'PRAGMA table_info("{table_name}")')
            tables[table_name] = [{"name": c["name"], "type": c["type"]} for c in col_cur]
        return {"tables": tables}
    finally:
        conn.close()
