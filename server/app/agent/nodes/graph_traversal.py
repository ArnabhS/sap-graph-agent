import json
import logging

import networkx as nx
from langchain_core.messages import HumanMessage, SystemMessage

from app.agent.state import AgentState
from app.graph.manager import GraphManager
from app.graph.models import NODE_PREFIX, NodeType
from app.llm.client import create_llm

logger = logging.getLogger(__name__)

TRAVERSAL_SYSTEM_PROMPT = """You are a graph analysis assistant for an SAP Order-to-Cash (O2C) system.

The graph contains these node types and their ID prefixes:
- SalesOrder (SO), SalesOrderItem (SOI)
- Delivery (DEL), DeliveryItem (DELI)
- BillingDocument (BILL), BillingDocumentItem (BILLI)
- JournalEntry (JE), Payment (PAY)
- Customer (CUST), Product (PROD), Plant (PLANT)

Node IDs use format: PREFIX:key (e.g., SO:740506, BILL:90504248, CUST:310000108)

Available operations:
1. trace_flow(node_id) — Follow the full O2C chain from/to a specific entity, returns all connected nodes along the flow
2. find_neighbors(node_id, depth) — Get nodes connected within N hops (default depth=1)
3. find_incomplete_flows(entity_type) — Find entities of the given type that are missing expected downstream links. entity_type is one of: SalesOrder, Delivery, BillingDocument
4. find_path(source_id, target_id) — Find shortest path between two specific nodes

Respond with a JSON object:
{"operation": "operation_name", "params": {"param1": "value1"}}

If the user references an entity by number only (e.g., "billing document 91150187"), construct the full node ID using the appropriate prefix (e.g., "BILL:91150187").

Respond with ONLY the JSON object, no explanation."""


# Edges that represent document flow (not master-data linkages)
_FLOW_EDGE_TYPES = {
    "SO_HAS_ITEM",
    "DEL_HAS_ITEM",
    "BILL_HAS_ITEM",
    "DELIVERED_BY",
    "BILLED_BY",
    "POSTED_AS",
    "CLEARED_BY",
}

MAX_TRACE_DEPTH = 6
MAX_TRACE_NODES = 100


def _trace_flow(G: nx.DiGraph, node_id: str) -> dict:
    if node_id not in G:
        return {"error": f"Node {node_id} not found"}

    visited = set()
    path_nodes = []

    def _walk(nid: str, direction: str = "both", depth: int = 0):
        if nid in visited or depth > MAX_TRACE_DEPTH or len(visited) > MAX_TRACE_NODES:
            return
        visited.add(nid)
        node_data = G.nodes[nid]
        path_nodes.append({"id": nid, "type": node_data.get("type", "Unknown")})

        if direction in ("both", "forward"):
            for succ in G.successors(nid):
                edge_type = G.edges[nid, succ].get("type", "")
                if edge_type in _FLOW_EDGE_TYPES:
                    _walk(succ, "forward", depth + 1)
        if direction in ("both", "backward"):
            for pred in G.predecessors(nid):
                edge_type = G.edges[pred, nid].get("type", "")
                if edge_type in _FLOW_EDGE_TYPES:
                    _walk(pred, "backward", depth + 1)

    _walk(node_id)
    return {"root": node_id, "flow_nodes": path_nodes, "count": len(path_nodes)}


def _find_neighbors(G: nx.DiGraph, node_id: str, depth: int = 1) -> dict:
    if node_id not in G:
        return {"error": f"Node {node_id} not found"}

    visited = {node_id}
    current_layer = {node_id}
    all_neighbors = []

    for d in range(depth):
        next_layer = set()
        for nid in current_layer:
            for nbr in list(G.predecessors(nid)) + list(G.successors(nid)):
                if nbr not in visited:
                    visited.add(nbr)
                    next_layer.add(nbr)
                    node_data = G.nodes[nbr]
                    all_neighbors.append({"id": nbr, "type": node_data.get("type", "Unknown"), "depth": d + 1})
        current_layer = next_layer

    return {"center": node_id, "neighbors": all_neighbors, "count": len(all_neighbors)}


def _collect_downstream_types(
    G: nx.DiGraph, node_id: str, visited: set[str] | None = None, depth: int = 0
) -> set[str]:
    if visited is None:
        visited = set()
    if node_id in visited or depth > MAX_TRACE_DEPTH:
        return set()
    visited.add(node_id)
    types = set()
    for succ in G.successors(node_id):
        edge_type = G.edges[node_id, succ].get("type", "")
        # Only follow document flow edges, not master-data links
        if edge_type not in _FLOW_EDGE_TYPES:
            continue
        succ_type = G.nodes[succ].get("type", "")
        if succ_type:
            types.add(succ_type)
        types |= _collect_downstream_types(G, succ, visited, depth + 1)
    return types


def _find_incomplete_flows(G: nx.DiGraph, entity_type: str) -> dict:
    expected_full_chain = {
        "SalesOrder": {
            "SalesOrderItem",
            "DeliveryItem",
            "BillingDocumentItem",
            "JournalEntry",
            "Payment",
        },
        "Delivery": {"DeliveryItem", "BillingDocumentItem"},
        "BillingDocument": {"BillingDocumentItem", "JournalEntry", "Payment"},
    }

    expected = expected_full_chain.get(entity_type)
    if expected is None:
        return {"error": f"Incomplete flow checks not supported for {entity_type}"}

    incomplete = []
    for nid, data in G.nodes(data=True):
        if data.get("type") != entity_type:
            continue
        downstream_types = _collect_downstream_types(G, nid)
        missing = expected - downstream_types
        if missing:
            incomplete.append({"id": nid, "missing_downstream": list(missing)})

    return {"entity_type": entity_type, "incomplete": incomplete, "count": len(incomplete)}


def _find_path(G: nx.DiGraph, source_id: str, target_id: str) -> dict:
    if source_id not in G:
        return {"error": f"Source node {source_id} not found"}
    if target_id not in G:
        return {"error": f"Target node {target_id} not found"}

    undirected = G.to_undirected()
    try:
        path = nx.shortest_path(undirected, source_id, target_id)
        path_details = [{"id": nid, "type": G.nodes[nid].get("type", "Unknown")} for nid in path]
        return {"source": source_id, "target": target_id, "path": path_details, "length": len(path)}
    except nx.NetworkXNoPath:
        return {"source": source_id, "target": target_id, "error": "No path found between these entities"}


OPERATIONS = {
    "trace_flow": lambda G, params: _trace_flow(G, params["node_id"]),
    "find_neighbors": lambda G, params: _find_neighbors(G, params["node_id"], params.get("depth", 1)),
    "find_incomplete_flows": lambda G, params: _find_incomplete_flows(G, params["entity_type"]),
    "find_path": lambda G, params: _find_path(G, params["source_id"], params["target_id"]),
}


async def graph_traversal_node(state: AgentState) -> dict:
    llm = create_llm(model=state.get("model"))

    messages = [
        SystemMessage(content=TRAVERSAL_SYSTEM_PROMPT),
        HumanMessage(content=state["user_query"]),
    ]

    response = await llm.ainvoke(messages)
    raw = response.content.strip()
    if raw.startswith("```"):
        lines = raw.split("\n")
        raw = "\n".join(lines[1:-1] if lines[-1].strip() == "```" else lines[1:])

    try:
        instruction = json.loads(raw)
    except json.JSONDecodeError:
        return {"error": f"Failed to parse graph operation: {raw}"}

    operation = instruction.get("operation", "")
    params = instruction.get("params", {})

    if operation not in OPERATIONS:
        return {"error": f"Unknown graph operation: {operation}"}

    G = GraphManager.get_graph()
    result = OPERATIONS[operation](G, params)

    if "error" in result:
        return {"error": result["error"]}

    highlighted = []
    for key in ("flow_nodes", "neighbors", "incomplete", "path"):
        if key in result:
            highlighted.extend(item["id"] for item in result[key] if "id" in item)

    return {"traversal_results": result, "highlighted_nodes": highlighted}
