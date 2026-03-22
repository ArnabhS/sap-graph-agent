import networkx as nx


class GraphManager:
    _instance: "GraphManager | None" = None
    _graph: nx.DiGraph | None = None

    @classmethod
    def initialize(cls, graph: nx.DiGraph):
        cls._graph = graph

    @classmethod
    def get_graph(cls) -> nx.DiGraph:
        if cls._graph is None:
            raise RuntimeError("Graph not initialized — call initialize() at startup")
        return cls._graph

    @classmethod
    def get_node(cls, node_id: str) -> dict | None:
        G = cls.get_graph()
        if node_id not in G:
            return None
        return {"id": node_id, **G.nodes[node_id]}

    @classmethod
    def get_neighbors(cls, node_id: str) -> list[dict]:
        G = cls.get_graph()
        if node_id not in G:
            return []
        neighbors = []
        for nbr in G.predecessors(node_id):
            edge_data = G.edges[nbr, node_id]
            neighbors.append({"id": nbr, "direction": "incoming", "edge_type": edge_data.get("type", ""), **G.nodes[nbr]})
        for nbr in G.successors(node_id):
            edge_data = G.edges[node_id, nbr]
            neighbors.append({"id": nbr, "direction": "outgoing", "edge_type": edge_data.get("type", ""), **G.nodes[nbr]})
        return neighbors

    @classmethod
    def get_summary(cls) -> dict:
        G = cls.get_graph()
        type_counts: dict[str, int] = {}
        for _, data in G.nodes(data=True):
            t = data.get("type", "Unknown")
            type_counts[t] = type_counts.get(t, 0) + 1

        edge_type_counts: dict[str, int] = {}
        for _, _, data in G.edges(data=True):
            t = data.get("type", "Unknown")
            edge_type_counts[t] = edge_type_counts.get(t, 0) + 1

        return {
            "total_nodes": G.number_of_nodes(),
            "total_edges": G.number_of_edges(),
            "node_types": type_counts,
            "edge_types": edge_type_counts,
        }

    @classmethod
    def get_nodes_by_type(cls, node_type: str, limit: int = 50, offset: int = 0) -> list[dict]:
        G = cls.get_graph()
        nodes = []
        for nid, data in G.nodes(data=True):
            if data.get("type") == node_type:
                nodes.append({"id": nid, **data})
        nodes.sort(key=lambda n: n["id"])
        return nodes[offset : offset + limit]
