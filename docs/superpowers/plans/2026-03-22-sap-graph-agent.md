# SAP Graph Agent — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a full-stack context graph system with LLM-powered natural language query interface for SAP Order-to-Cash data — ingesting JSONL → SQLite + NetworkX graph, exposing a LangGraph agent pipeline via WebSocket, and rendering an interactive force-directed graph with chat panel in React.

**Architecture:** FastAPI backend ingests 19 JSONL entity types into SQLite and constructs a read-only NetworkX graph at startup. A LangGraph agent pipeline classifies user queries (SQL vs graph traversal vs rejected), executes the appropriate operation, and streams natural language responses via WebSocket. React frontend renders a dark-themed force-directed graph canvas (left 70%) with a chat panel (right 30%), supporting node expansion, metadata popups, and highlight animations driven by agent responses.

**Tech Stack:** Python 3.11+ / FastAPI / LangGraph / langchain-openai (OpenRouter) / SQLite / NetworkX / Redis (Upstash) · React 18 / TypeScript / Vite / Zustand / Tailwind CSS / react-force-graph-2d

**Spec:** `docs/superpowers/specs/2026-03-22-sap-graph-agent-design.md`

---

## Design Decisions (locked in during brainstorming)

| Decision | Value |
|---|---|
| Data source | `/Users/arnabh/Downloads/sap-o2c-data/` — 19 entity folders, each with 1+ JSONL part files |
| Entity name mapping | `journal_entry_items_accounts_receivable` → table `journal_entry_items`; `payments_accounts_receivable` → table `payments` |
| Graph exclusions | `product_storage_locations` (16.7K rows) and `product_plants` (3K rows) are SQLite-only — not loaded into NetworkX |
| LLM provider | OpenRouter — default model: `minimax/minimax-m2.5:free`; options: `minimax/minimax-m2.7`, `anthropic/claude-sonnet-4.6` |
| Model selection | User selects from frontend dropdown; model ID sent with each WebSocket query |
| Redis | Upstash via `REDIS_URL` env var; graceful fallback to in-memory dict |
| Tests | Skipped per user preference |
| UI theme | Dark minimalist — `#09090b` canvas, luminous colored nodes, frosted-glass panels, Plus Jakarta Sans font |

---

## File Structure

```
sap-graph-agent/
├── server/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py                     # FastAPI app, lifespan, CORS
│   │   ├── core/
│   │   │   ├── __init__.py
│   │   │   ├── settings.py             # Pydantic settings from .env
│   │   │   └── database.py             # SQLite connection manager
│   │   ├── ingestion/
│   │   │   ├── __init__.py
│   │   │   ├── loader.py               # JSONL folder → SQLite tables
│   │   │   └── graph_builder.py        # SQLite → NetworkX graph
│   │   ├── agent/
│   │   │   ├── __init__.py
│   │   │   ├── graph.py                # LangGraph state machine
│   │   │   ├── state.py                # AgentState TypedDict
│   │   │   ├── nodes/
│   │   │   │   ├── __init__.py
│   │   │   │   ├── router.py           # Intent classification
│   │   │   │   ├── sql_query.py        # NL → SQL generation + execution
│   │   │   │   ├── graph_traversal.py  # NetworkX operations
│   │   │   │   └── formatter.py        # Results → NL + highlights
│   │   │   └── guardrails.py           # SQL validation + security
│   │   ├── graph/
│   │   │   ├── __init__.py
│   │   │   ├── manager.py              # NetworkX graph singleton
│   │   │   └── models.py              # Node/Edge enums + type maps
│   │   ├── api/
│   │   │   ├── __init__.py
│   │   │   ├── websocket.py            # WebSocket handler + streaming
│   │   │   └── routes.py               # REST endpoints
│   │   └── llm/
│   │       ├── __init__.py
│   │       └── client.py               # OpenRouter ChatOpenAI factory
│   ├── pyproject.toml
│   └── .env.example
├── client/
│   ├── src/
│   │   ├── App.tsx                     # Root layout
│   │   ├── main.tsx                    # React entry
│   │   ├── index.css                   # Tailwind + custom dark theme
│   │   ├── components/
│   │   │   ├── GraphCanvas.tsx         # react-force-graph-2d wrapper
│   │   │   ├── NodeDetail.tsx          # Metadata popup on node click
│   │   │   ├── ChatPanel.tsx           # Chat sidebar
│   │   │   ├── ChatMessage.tsx         # Message bubble
│   │   │   └── Header.tsx             # Top nav + model selector
│   │   ├── stores/
│   │   │   ├── graphStore.ts           # Graph data + selections + highlights
│   │   │   └── chatStore.ts            # Messages + streaming + session
│   │   ├── hooks/
│   │   │   ├── useWebSocket.ts         # WS connection + message dispatch
│   │   │   └── useGraph.ts             # Graph data fetching
│   │   ├── types/
│   │   │   └── index.ts                # Shared type definitions
│   │   └── utils/
│   │       └── formatters.ts           # Display helpers
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.ts
│   ├── postcss.config.js
│   └── tsconfig.json
└── docs/
    └── superpowers/
        ├── specs/
        │   └── 2026-03-22-sap-graph-agent-design.md
        └── plans/
            └── 2026-03-22-sap-graph-agent.md
```

---

## Phase 1: Project Setup

### Task 1: Repository and Server Scaffolding

**Files:**
- Create: `server/pyproject.toml`
- Create: `server/.env.example`
- Create: `server/app/__init__.py` (empty)
- Create: `server/app/core/__init__.py` (empty)
- Create: `server/app/ingestion/__init__.py` (empty)
- Create: `server/app/agent/__init__.py` (empty)
- Create: `server/app/agent/nodes/__init__.py` (empty)
- Create: `server/app/graph/__init__.py` (empty)
- Create: `server/app/api/__init__.py` (empty)
- Create: `server/app/llm/__init__.py` (empty)

- [ ] **Step 1: Initialize git repo**

```bash
cd /Users/arnabh/projects/sap-graph-agent
git init
echo '__pycache__/
*.pyc
.env
*.db
node_modules/
dist/
.vite/
' > .gitignore
```

- [ ] **Step 2: Create `server/pyproject.toml`**

```toml
[project]
name = "sap-graph-agent"
version = "0.1.0"
requires-python = ">=3.11"
dependencies = [
    "fastapi[standard]",
    "uvicorn[standard]",
    "websockets",
    "pydantic-settings",
    "langgraph",
    "langchain-openai",
    "networkx",
    "redis",
    "python-dotenv",
]

[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"
```

- [ ] **Step 3: Create `server/.env.example`**

```env
OPENROUTER_API_KEY=sk-or-v1-xxxx
REDIS_URL=rediss://default:xxxx@xxxx.upstash.io:6379
DATA_DIR=/Users/arnabh/Downloads/sap-o2c-data
DEFAULT_MODEL=minimax/minimax-m2.5:free
```

- [ ] **Step 4: Create all `__init__.py` files**

Create empty `__init__.py` in each package directory listed above.

- [ ] **Step 5: Install dependencies**

```bash
cd server
pip install -e .
```

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore: scaffold server project with dependencies"
```

---

### Task 2: Client Scaffolding

**Files:**
- Create: `client/` (via Vite scaffold)
- Modify: `client/package.json` (add dependencies)
- Modify: `client/tailwind.config.ts`
- Create: `client/postcss.config.js`

- [ ] **Step 1: Scaffold Vite React-TS project**

```bash
cd /Users/arnabh/projects/sap-graph-agent
npm create vite@latest client -- --template react-ts
```

- [ ] **Step 2: Install dependencies**

```bash
cd client
npm install
npm install zustand react-force-graph-2d tailwindcss @tailwindcss/vite
```

- [ ] **Step 3: Configure Tailwind**

Update `client/vite.config.ts`:

```typescript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:8000",
      "/ws": { target: "http://localhost:8000", ws: true },
    },
  },
});
```

Replace `client/src/index.css` with:

```css
@import "tailwindcss";
```

- [ ] **Step 4: Clean up Vite defaults**

Delete `client/src/App.css`, `client/src/assets/`. Clear out default content from `App.tsx` — leave a minimal shell:

```tsx
function App() {
  return <div className="h-screen bg-zinc-950 text-zinc-50">SAP Graph Agent</div>;
}

export default App;
```

- [ ] **Step 5: Verify client starts**

```bash
cd client && npm run dev
```

Open `http://localhost:5173` — should show dark page with "SAP Graph Agent" text.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore: scaffold React client with Vite, Tailwind, Zustand"
```

---

## Phase 2: Data Layer

### Task 3: Core Settings and Database

**Files:**
- Create: `server/app/core/settings.py`
- Create: `server/app/core/database.py`

- [ ] **Step 1: Create `server/app/core/settings.py`**

```python
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    openrouter_api_key: str = ""
    redis_url: str = ""
    data_dir: str = "/Users/arnabh/Downloads/sap-o2c-data"
    default_model: str = "minimax/minimax-m2.5:free"
    db_path: str = "sap_o2c.db"
    sql_timeout: int = 5
    sql_max_rows: int = 1000
    session_ttl: int = 86400  # 24 hours

    model_config = {"env_file": ".env", "extra": "ignore"}


settings = Settings()
```

- [ ] **Step 2: Create `server/app/core/database.py`**

```python
import sqlite3
from pathlib import Path

from app.core.settings import settings

_write_conn: sqlite3.Connection | None = None
_db_path: Path = Path(settings.db_path)


def get_write_connection() -> sqlite3.Connection:
    global _write_conn
    if _write_conn is None:
        _write_conn = sqlite3.connect(str(_db_path))
        _write_conn.execute("PRAGMA journal_mode=WAL")
    return _write_conn


def get_read_connection() -> sqlite3.Connection:
    uri = f"file:{_db_path}?mode=ro"
    conn = sqlite3.connect(uri, uri=True)
    conn.row_factory = sqlite3.Row
    return conn


def close_connections():
    global _write_conn
    if _write_conn:
        _write_conn.close()
        _write_conn = None
```

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: add Pydantic settings and SQLite connection manager"
```

---

### Task 4: JSONL Ingestion Loader

**Files:**
- Create: `server/app/ingestion/loader.py`

- [ ] **Step 1: Create `server/app/ingestion/loader.py`**

This module reads every entity folder in the data directory, discovers all `.jsonl` part files, infers the schema from the first record, creates a SQLite table, and bulk-inserts all records.

```python
import json
import logging
import sqlite3
from pathlib import Path

from app.core.settings import settings

logger = logging.getLogger(__name__)

FOLDER_TO_TABLE = {
    "journal_entry_items_accounts_receivable": "journal_entry_items",
    "payments_accounts_receivable": "payments",
}


def _infer_sql_type(value) -> str:
    if value is None:
        return "TEXT"
    if isinstance(value, bool):
        return "INTEGER"
    if isinstance(value, int):
        return "INTEGER"
    if isinstance(value, float):
        return "REAL"
    return "TEXT"


def _serialize_value(value):
    if isinstance(value, (dict, list)):
        return json.dumps(value)
    if isinstance(value, bool):
        return int(value)
    return value


def _load_entity(conn: sqlite3.Connection, entity_dir: Path, table_name: str):
    jsonl_files = sorted(entity_dir.glob("*.jsonl"))
    if not jsonl_files:
        logger.warning("No JSONL files in %s, skipping", entity_dir.name)
        return

    first_record = None
    for jf in jsonl_files:
        with open(jf) as f:
            line = f.readline().strip()
            if line:
                first_record = json.loads(line)
                break

    if not first_record:
        logger.warning("Empty JSONL data in %s, skipping", entity_dir.name)
        return

    columns = list(first_record.keys())
    col_defs = ", ".join(
        f'"{col}" {_infer_sql_type(first_record[col])}' for col in columns
    )
    conn.execute(f'CREATE TABLE IF NOT EXISTS "{table_name}" ({col_defs})')

    placeholders = ", ".join("?" for _ in columns)
    insert_sql = f'INSERT INTO "{table_name}" ({", ".join(columns)}) VALUES ({placeholders})'

    batch = []
    for jf in jsonl_files:
        with open(jf) as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                record = json.loads(line)
                row = tuple(_serialize_value(record.get(col)) for col in columns)
                batch.append(row)
                if len(batch) >= 1000:
                    conn.executemany(insert_sql, batch)
                    batch.clear()

    if batch:
        conn.executemany(insert_sql, batch)

    conn.commit()
    logger.info("Loaded %s → table '%s'", entity_dir.name, table_name)


def ingest_all(conn: sqlite3.Connection):
    data_dir = Path(settings.data_dir)
    if not data_dir.is_dir():
        raise FileNotFoundError(f"Data directory not found: {data_dir}")

    # Skip ingestion if database already has tables (prevents duplication on restart)
    cur = conn.execute("SELECT count(*) FROM sqlite_master WHERE type='table'")
    if cur.fetchone()[0] > 0:
        logger.info("Database already populated, skipping ingestion")
        return

    for entity_dir in sorted(data_dir.iterdir()):
        if not entity_dir.is_dir():
            continue
        table_name = FOLDER_TO_TABLE.get(entity_dir.name, entity_dir.name)
        _load_entity(conn, entity_dir, table_name)

    logger.info("Ingestion complete")
```

- [ ] **Step 2: Verify ingestion works standalone**

```bash
cd server
python -c "
from app.core.database import get_write_connection
from app.ingestion.loader import ingest_all
conn = get_write_connection()
ingest_all(conn)
cur = conn.execute('SELECT name FROM sqlite_master WHERE type=\"table\"')
for row in cur: print(row[0])
"
```

Expected: prints all 19 table names (with the two renamed ones).

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: JSONL ingestion loader with auto-schema inference"
```

---

### Task 5: Graph Models, Builder, and Manager

**Files:**
- Create: `server/app/graph/models.py`
- Create: `server/app/ingestion/graph_builder.py`
- Create: `server/app/graph/manager.py`

- [ ] **Step 1: Create `server/app/graph/models.py`**

```python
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
```

- [ ] **Step 2: Create `server/app/ingestion/graph_builder.py`**

Builds the NetworkX graph from SQLite after ingestion. Excludes `product_storage_locations` and `product_plants` (too noisy for graph visualization).

```python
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

    # SalesOrderItem → DELIVERED_BY → DeliveryItem (delivery_item.referenceSdDocument = salesOrder)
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
    # JournalEntry now has composite PK (accountingDocument, accountingDocumentItem),
    # so we need to find all JE nodes matching the accountingDocument from billing headers.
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
    # Build lookup: clearingAccountingDocument → list of JE node IDs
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
    # soldToParty contains the customer number, but Customer nodes use businessPartner as PK.
    # Build a lookup from customer → businessPartner to resolve the FK correctly.
    cust_to_bp: dict[str, str] = {}
    cur = conn.execute("SELECT businessPartner, customer FROM business_partners WHERE customer != ''")
    for row in cur:
        cust_to_bp[row["customer"]] = row["businessPartner"]

    cur = conn.execute("SELECT salesOrder, soldToParty FROM sales_order_headers WHERE soldToParty != ''")
    sold_count = 0
    for row in cur:
        so_id = _make_node_id("SO", row["salesOrder"])
        # soldToParty may be customer number or businessPartner — try both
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
```

- [ ] **Step 3: Create `server/app/graph/manager.py`**

```python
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
```

- [ ] **Step 4: Verify graph builds**

```bash
cd server
python -c "
from app.core.database import get_write_connection
from app.ingestion.loader import ingest_all
from app.ingestion.graph_builder import build_graph
conn = get_write_connection()
ingest_all(conn)
G = build_graph(conn)
print(f'Nodes: {G.number_of_nodes()}, Edges: {G.number_of_edges()}')
"
```

Expected: prints node/edge counts. Nodes should be ~1000-1100 (excluding product_plants and product_storage_locations). Edges should be several hundred.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: graph models, NetworkX builder, and graph manager singleton"
```

---

## Phase 3: LLM and Agent Pipeline

### Task 6: LLM Client Factory

**Files:**
- Create: `server/app/llm/client.py`

- [ ] **Step 1: Create `server/app/llm/client.py`**

```python
from langchain_openai import ChatOpenAI

from app.core.settings import settings

AVAILABLE_MODELS = {
    "minimax/minimax-m2.5:free": "MiniMax M2.5 (Free)",
    "minimax/minimax-m2.7": "MiniMax M2.7",
    "anthropic/claude-sonnet-4.6": "Claude Sonnet 4.6",
}


def create_llm(model: str | None = None, streaming: bool = False) -> ChatOpenAI:
    model_id = model or settings.default_model
    if model_id not in AVAILABLE_MODELS:
        model_id = settings.default_model

    return ChatOpenAI(
        model=model_id,
        openai_api_key=settings.openrouter_api_key,
        openai_api_base="https://openrouter.ai/api/v1",
        streaming=streaming,
        temperature=0,
        max_tokens=4096,
    )
```

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "feat: OpenRouter LLM client factory with model selection"
```

---

### Task 7: Agent State and Guardrails

**Files:**
- Create: `server/app/agent/state.py`
- Create: `server/app/agent/guardrails.py`

- [ ] **Step 1: Create `server/app/agent/state.py`**

```python
from typing import TypedDict


class AgentState(TypedDict):
    user_query: str
    session_id: str
    model: str
    intent: str
    sql_query: str | None
    sql_results: list[dict] | None
    traversal_results: dict | None
    highlighted_nodes: list[str]
    response: str
    error: str | None
    conversation_history: list[dict]
```

- [ ] **Step 2: Create `server/app/agent/guardrails.py`**

```python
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
```

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: agent state model and SQL guardrails"
```

---

### Task 8: Router Node

**Files:**
- Create: `server/app/agent/nodes/router.py`

- [ ] **Step 1: Create `server/app/agent/nodes/router.py`**

```python
import logging

from langchain_core.messages import HumanMessage, SystemMessage

from app.agent.state import AgentState
from app.llm.client import create_llm

logger = logging.getLogger(__name__)

ROUTER_SYSTEM_PROMPT = """You are an intent classifier for an SAP Order-to-Cash data analysis system.

Classify the user's query into exactly one of these categories:

- sql_query: Questions about aggregations, counts, totals, filtering, comparisons, rankings, averages, sums, or listing specific records. Examples: "total revenue by organization", "which products have the most orders", "show orders for customer X".

- graph_traversal: Questions about tracing flows, finding paths between entities, exploring relationships, checking completeness of O2C chains, or navigating connections. Examples: "trace the flow of billing document X", "find orders with incomplete deliveries", "what is connected to sales order Y".

- rejected: Questions that are not related to SAP Order-to-Cash data (orders, deliveries, billing, payments, customers, products, plants, journal entries).

Respond with ONLY the category name: sql_query, graph_traversal, or rejected. No explanation."""


async def router_node(state: AgentState) -> dict:
    llm = create_llm(model=state.get("model"))

    # Include recent conversation for context-aware routing of follow-up questions
    history_context = ""
    if state.get("conversation_history"):
        recent = state["conversation_history"][-4:]
        history_context = "\n\nRecent conversation:\n" + "\n".join(
            f"{'User' if m['role'] == 'user' else 'Assistant'}: {m['content'][:200]}" for m in recent
        )

    messages = [
        SystemMessage(content=ROUTER_SYSTEM_PROMPT),
        HumanMessage(content=f"{state['user_query']}{history_context}"),
    ]

    response = await llm.ainvoke(messages)
    intent = response.content.strip().lower().replace('"', "").replace("'", "")

    valid_intents = {"sql_query", "graph_traversal", "rejected"}
    if intent not in valid_intents:
        logger.warning("Router returned unexpected intent '%s', defaulting to sql_query", intent)
        intent = "sql_query"

    logger.info("Router classified query as: %s", intent)
    return {"intent": intent}
```

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "feat: router node for intent classification"
```

---

### Task 9: SQL Query Node

**Files:**
- Create: `server/app/agent/nodes/sql_query.py`

- [ ] **Step 1: Create `server/app/agent/nodes/sql_query.py`**

```python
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
            HumanMessage(content=f"The following SQL failed with error: {error_msg}\nOriginal SQL: {sql}\n\nFix the SQL for this question: {state['user_query']}"),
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
```

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "feat: SQL query node with schema context, validation, and retry"
```

---

### Task 10: Graph Traversal Node

**Files:**
- Create: `server/app/agent/nodes/graph_traversal.py`

- [ ] **Step 1: Create `server/app/agent/nodes/graph_traversal.py`**

```python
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
    "SO_HAS_ITEM", "DEL_HAS_ITEM", "BILL_HAS_ITEM",
    "DELIVERED_BY", "BILLED_BY", "POSTED_AS", "CLEARED_BY",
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


def _collect_downstream_types(G: nx.DiGraph, node_id: str, visited: set[str] | None = None, depth: int = 0) -> set[str]:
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
        "SalesOrder": {"SalesOrderItem", "DeliveryItem", "BillingDocumentItem", "JournalEntry", "Payment"},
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
```

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "feat: graph traversal node with 4 fixed operations"
```

---

### Task 11: Formatter Node

**Files:**
- Create: `server/app/agent/nodes/formatter.py`

- [ ] **Step 1: Create `server/app/agent/nodes/formatter.py`**

```python
import json
import logging
import re

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.runnables import RunnableConfig

from app.agent.state import AgentState
from app.graph.models import NODE_PREFIX
from app.llm.client import create_llm

logger = logging.getLogger(__name__)

FORMATTER_SYSTEM_PROMPT = """You are a helpful assistant that explains SAP Order-to-Cash data analysis results in clear, concise natural language.

Given a user's question and the raw query results, provide a clear answer. Rules:
- Reference actual data from the results — never invent or hallucinate values
- Use specific numbers, IDs, and names from the results
- Format large result sets as summaries (e.g., "The top 5 products by billing count are...")
- Keep responses concise but complete
- If results are empty, say so clearly
- When mentioning entity IDs, use their full form (e.g., sales order 740506, billing document 90504248)"""

PREFIX_PATTERN = re.compile(
    r"\b(" + "|".join(re.escape(p) for p in NODE_PREFIX.values()) + r"):([A-Za-z0-9\-]+)"
)


def _extract_node_ids(text: str) -> list[str]:
    return [f"{m.group(1)}:{m.group(2)}" for m in PREFIX_PATTERN.finditer(text)]


async def formatter_node(state: AgentState, config: RunnableConfig) -> dict:
    """Format results into natural language.

    Uses llm.ainvoke() (not astream) so that LangGraph's messages stream mode
    can transparently intercept and emit tokens to the WebSocket handler.
    The config parameter is required for proper context propagation in async nodes.
    """
    if state.get("error"):
        return {"response": f"I encountered an issue: {state['error']}"}

    llm = create_llm(model=state.get("model"), streaming=True)

    results_context = ""
    if state.get("sql_results") is not None:
        results_data = state["sql_results"][:50]
        results_context = f"SQL Query: {state.get('sql_query', 'N/A')}\nResults ({len(state['sql_results'])} rows):\n{json.dumps(results_data, indent=2, default=str)}"
    elif state.get("traversal_results") is not None:
        results_context = f"Graph Traversal Results:\n{json.dumps(state['traversal_results'], indent=2, default=str)}"
    else:
        return {"response": "No results were generated for your query."}

    messages = [
        SystemMessage(content=FORMATTER_SYSTEM_PROMPT),
        HumanMessage(content=f"User question: {state['user_query']}\n\n{results_context}"),
    ]

    # Use ainvoke — LangGraph's messages stream mode intercepts the LLM callback
    # and streams tokens to the WebSocket handler automatically.
    response = await llm.ainvoke(messages, config=config)
    full_response = response.content

    highlighted = list(state.get("highlighted_nodes", []))
    if state.get("sql_results"):
        for row in state["sql_results"][:20]:
            for val in row.values():
                if isinstance(val, str):
                    highlighted.extend(_extract_node_ids(val))

    return {"response": full_response, "highlighted_nodes": highlighted}
```

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "feat: formatter node with streaming LLM and node ID extraction"
```

---

### Task 12: LangGraph Pipeline

**Files:**
- Create: `server/app/agent/graph.py`

- [ ] **Step 1: Create `server/app/agent/graph.py`**

```python
from langgraph.graph import END, START, StateGraph

from app.agent.nodes.formatter import formatter_node
from app.agent.nodes.graph_traversal import graph_traversal_node
from app.agent.nodes.router import router_node
from app.agent.nodes.sql_query import sql_query_node
from app.agent.state import AgentState

REJECTION_MESSAGE = "This system is designed to answer questions related to the SAP Order-to-Cash dataset only. Please ask a question about orders, deliveries, billing, payments, customers, products, or plants."


async def rejection_node(state: AgentState) -> dict:
    return {"response": REJECTION_MESSAGE}


def _route_intent(state: AgentState) -> str:
    intent = state.get("intent", "rejected")
    if intent == "sql_query":
        return "sql_query"
    elif intent == "graph_traversal":
        return "graph_traversal"
    return "rejected"


def build_agent_graph():
    builder = StateGraph(AgentState)

    builder.add_node("router", router_node)
    builder.add_node("sql_query", sql_query_node)
    builder.add_node("graph_traversal", graph_traversal_node)
    builder.add_node("formatter", formatter_node)
    builder.add_node("rejected", rejection_node)

    builder.add_edge(START, "router")
    builder.add_conditional_edges(
        "router",
        _route_intent,
        {"sql_query": "sql_query", "graph_traversal": "graph_traversal", "rejected": "rejected"},
    )
    builder.add_edge("sql_query", "formatter")
    builder.add_edge("graph_traversal", "formatter")
    builder.add_edge("formatter", END)
    builder.add_edge("rejected", END)

    return builder.compile()


agent_graph = build_agent_graph()
```

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "feat: LangGraph state machine with router → sql/graph/reject → formatter"
```

---

## Phase 4: API Layer

### Task 13: REST API Routes

**Files:**
- Create: `server/app/api/routes.py`

- [ ] **Step 1: Create `server/app/api/routes.py`**

```python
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


@router.get("/graph/node/{node_id:path}")
async def graph_node(node_id: str):
    node = GraphManager.get_node(node_id)
    if node is None:
        return {"error": f"Node {node_id} not found"}
    return node


@router.get("/graph/node/{node_id:path}/neighbors")
async def graph_node_neighbors(node_id: str):
    neighbors = GraphManager.get_neighbors(node_id)
    return {"node_id": node_id, "neighbors": neighbors, "count": len(neighbors)}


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
```

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "feat: REST API routes for graph, schema, health, and models"
```

---

### Task 14: WebSocket Handler

**Files:**
- Create: `server/app/api/websocket.py`

- [ ] **Step 1: Create `server/app/api/websocket.py`**

```python
import json
import logging
import uuid

import redis.asyncio as aioredis
from fastapi import WebSocket, WebSocketDisconnect

from app.agent.graph import agent_graph
from app.agent.state import AgentState
from app.core.settings import settings

logger = logging.getLogger(__name__)

_redis: aioredis.Redis | None = None
_memory_sessions: dict[str, list[dict]] = {}


async def init_redis():
    global _redis
    if not settings.redis_url:
        logger.warning("No REDIS_URL configured — using in-memory session storage")
        return
    try:
        _redis = aioredis.from_url(settings.redis_url, decode_responses=True)
        await _redis.ping()
        logger.info("Connected to Redis")
    except Exception as e:
        logger.warning("Redis connection failed (%s) — falling back to in-memory storage", e)
        _redis = None


async def _get_history(session_id: str) -> list[dict]:
    if _redis:
        try:
            data = await _redis.get(f"session:{session_id}")
            if data:
                return json.loads(data)
        except Exception as e:
            logger.warning("Redis read failed: %s", e)
    return _memory_sessions.get(session_id, [])


async def _save_history(session_id: str, history: list[dict]):
    trimmed = history[-20:]
    if _redis:
        try:
            await _redis.set(f"session:{session_id}", json.dumps(trimmed), ex=settings.session_ttl)
            return
        except Exception as e:
            logger.warning("Redis write failed: %s", e)
    _memory_sessions[session_id] = trimmed


async def websocket_handler(websocket: WebSocket):
    session_id = websocket.query_params.get("session_id") or str(uuid.uuid4())
    await websocket.accept()
    await websocket.send_json({"type": "session", "session_id": session_id})

    history = await _get_history(session_id)
    if history:
        await websocket.send_json({"type": "history", "messages": history})

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                await websocket.send_json({"type": "error", "message": "Invalid JSON"})
                continue

            if data.get("type") != "query":
                continue

            user_message = data.get("message", "").strip()
            model = data.get("model", settings.default_model)
            if not user_message:
                continue

            history = await _get_history(session_id)
            history.append({"role": "user", "content": user_message})

            await websocket.send_json({"type": "status", "status": "routing", "message": "Classifying your question..."})

            initial_state: AgentState = {
                "user_query": user_message,
                "session_id": session_id,
                "model": model,
                "intent": "",
                "sql_query": None,
                "sql_results": None,
                "traversal_results": None,
                "highlighted_nodes": [],
                "response": "",
                "error": None,
                "conversation_history": history,
            }

            try:
                final_state = None
                async for chunk in agent_graph.astream(
                    initial_state,
                    stream_mode=["updates", "messages"],
                    version="v2",
                ):
                    if chunk["type"] == "updates":
                        node_updates = chunk["data"]
                        for node_name, update in node_updates.items():
                            if node_name == "router":
                                intent = update.get("intent", "")
                                status_map = {
                                    "sql_query": ("generating_sql", "Generating SQL query..."),
                                    "graph_traversal": ("traversing", "Analyzing graph relationships..."),
                                    "rejected": ("rejected", ""),
                                }
                                if intent in status_map:
                                    st, msg = status_map[intent]
                                    if msg:
                                        await websocket.send_json({"type": "status", "status": st, "message": msg})

                            if node_name == "sql_query":
                                sql = update.get("sql_query")
                                if sql:
                                    await websocket.send_json({"type": "sql", "query": sql})
                                    await websocket.send_json({"type": "status", "status": "formatting", "message": "Composing answer..."})

                            if node_name == "graph_traversal":
                                await websocket.send_json({"type": "status", "status": "formatting", "message": "Composing answer..."})

                            if node_name == "formatter" or node_name == "rejected":
                                final_state = update

                    elif chunk["type"] == "messages":
                        msg_chunk, metadata = chunk["data"]
                        if msg_chunk.content and metadata.get("langgraph_node") == "formatter":
                            await websocket.send_json({"type": "stream", "token": msg_chunk.content})

                if final_state:
                    response_text = final_state.get("response", "")
                    highlighted = final_state.get("highlighted_nodes", [])

                    if highlighted:
                        await websocket.send_json({"type": "highlights", "node_ids": highlighted})

                    await websocket.send_json({"type": "done", "full_response": response_text})

                    history.append({"role": "assistant", "content": response_text})
                    await _save_history(session_id, history)

            except Exception as e:
                logger.exception("Agent pipeline error")
                await websocket.send_json({"type": "error", "message": "I'm having trouble processing your request. Please try again."})

    except WebSocketDisconnect:
        logger.info("WebSocket disconnected: session %s", session_id)
```

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "feat: WebSocket handler with streaming, status updates, and Redis sessions"
```

---

### Task 15: FastAPI Main and Server Startup

**Files:**
- Create: `server/app/main.py`

- [ ] **Step 1: Create `server/app/main.py`**

```python
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as api_router
from app.api.websocket import init_redis, websocket_handler
from app.core.database import close_connections, get_write_connection
from app.graph.manager import GraphManager
from app.ingestion.graph_builder import build_graph
from app.ingestion.loader import ingest_all

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting up — ingesting data...")
    conn = get_write_connection()
    ingest_all(conn)

    logger.info("Building graph...")
    graph = build_graph(conn)
    GraphManager.initialize(graph)

    await init_redis()

    logger.info("Startup complete")
    yield

    close_connections()
    logger.info("Shutdown complete")


app = FastAPI(title="SAP Graph Agent", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


@app.websocket("/ws/chat")
async def ws_chat(websocket):
    await websocket_handler(websocket)
```

- [ ] **Step 2: Verify server starts and ingests data**

```bash
cd server
cp .env.example .env
# Fill in OPENROUTER_API_KEY and REDIS_URL in .env
uvicorn app.main:app --reload --port 8000
```

Expected: logs show ingestion of all 19 entities, graph node/edge counts, Redis connection (or fallback). `GET http://localhost:8000/api/health` returns `{"status": "ok"}`. `GET http://localhost:8000/api/graph/summary` returns node type counts.

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: FastAPI app with lifespan startup (ingest, graph, redis)"
```

---

## Phase 5: Frontend Foundation

### Task 16: TypeScript Types

**Files:**
- Create: `client/src/types/index.ts`

- [ ] **Step 1: Create `client/src/types/index.ts`**

```typescript
export interface GraphNode {
  id: string;
  type: string;
  label?: string;
  count?: number;
  color?: string;
  x?: number;
  y?: number;
  [key: string]: unknown;
}

export interface GraphEdge {
  source: string;
  target: string;
  type: string;
  count?: number;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  sql?: string;
  timestamp: number;
}

export interface WSMessage {
  type: "query";
  message: string;
  model?: string;
  conversation_id?: string;
}

export interface WSResponse {
  type: "status" | "sql" | "stream" | "highlights" | "done" | "error" | "session" | "history";
  status?: string;
  message?: string;
  query?: string;
  token?: string;
  node_ids?: string[];
  full_response?: string;
  session_id?: string;
}

export interface ModelOption {
  id: string;
  name: string;
}

export const NODE_COLORS: Record<string, string> = {
  SalesOrder: "#3b82f6",
  SalesOrderItem: "#60a5fa",
  Delivery: "#22c55e",
  DeliveryItem: "#4ade80",
  BillingDocument: "#f97316",
  BillingDocumentItem: "#fb923c",
  JournalEntry: "#8b5cf6",
  Payment: "#a855f7",
  Customer: "#ef4444",
  Product: "#14b8a6",
  Plant: "#f59e0b",
};
```

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "feat: TypeScript type definitions for graph, chat, and WebSocket"
```

---

### Task 17: Zustand Stores

**Files:**
- Create: `client/src/stores/graphStore.ts`
- Create: `client/src/stores/chatStore.ts`

- [ ] **Step 1: Create `client/src/stores/graphStore.ts`**

```typescript
import { create } from "zustand";
import type { GraphNode, GraphEdge } from "../types";

interface GraphState {
  nodes: GraphNode[];
  edges: GraphEdge[];
  selectedNode: GraphNode | null;
  highlightedNodeIds: Set<string>;
  expandedTypes: Set<string>;
  loading: boolean;

  setGraphData: (nodes: GraphNode[], edges: GraphEdge[]) => void;
  selectNode: (node: GraphNode | null) => void;
  setHighlights: (ids: string[]) => void;
  clearHighlights: () => void;
  addExpandedNodes: (nodes: GraphNode[], edges: GraphEdge[]) => void;
  addExpandedType: (type: string) => void;
  setLoading: (loading: boolean) => void;
}

export const useGraphStore = create<GraphState>((set) => ({
  nodes: [],
  edges: [],
  selectedNode: null,
  highlightedNodeIds: new Set(),
  expandedTypes: new Set(),
  loading: false,

  setGraphData: (nodes, edges) => set({ nodes, edges }),

  selectNode: (node) => set({ selectedNode: node }),

  setHighlights: (ids) => set({ highlightedNodeIds: new Set(ids) }),

  clearHighlights: () => set({ highlightedNodeIds: new Set() }),

  addExpandedNodes: (newNodes, newEdges) =>
    set((state) => {
      const existingIds = new Set(state.nodes.map((n) => n.id));
      const uniqueNodes = newNodes.filter((n) => !existingIds.has(n.id));
      const existingEdgeKeys = new Set(
        state.edges.map((e) => `${e.source}-${e.target}`)
      );
      const uniqueEdges = newEdges.filter(
        (e) => !existingEdgeKeys.has(`${e.source}-${e.target}`)
      );
      return {
        nodes: [...state.nodes, ...uniqueNodes],
        edges: [...state.edges, ...uniqueEdges],
      };
    }),

  addExpandedType: (type) =>
    set((state) => ({
      expandedTypes: new Set([...state.expandedTypes, type]),
    })),

  setLoading: (loading) => set({ loading }),
}));
```

- [ ] **Step 2: Create `client/src/stores/chatStore.ts`**

```typescript
import { create } from "zustand";
import type { ChatMessage } from "../types";

interface ChatState {
  messages: ChatMessage[];
  isStreaming: boolean;
  streamingContent: string;
  currentSql: string | null;
  statusMessage: string | null;
  sessionId: string | null;
  selectedModel: string;

  addMessage: (message: ChatMessage) => void;
  appendStreamToken: (token: string) => void;
  finalizeStream: (fullResponse: string) => void;
  setSql: (sql: string | null) => void;
  setStatus: (status: string | null) => void;
  setSessionId: (id: string) => void;
  setSelectedModel: (model: string) => void;
  setStreaming: (streaming: boolean) => void;
  setMessages: (messages: ChatMessage[]) => void;
  clearMessages: () => void;
}

export const useChatStore = create<ChatState>((set) => ({
  messages: [],
  isStreaming: false,
  streamingContent: "",
  currentSql: null,
  statusMessage: null,
  sessionId: localStorage.getItem("sap_session_id"),
  selectedModel: "minimax/minimax-m2.5:free",

  addMessage: (message) =>
    set((state) => ({ messages: [...state.messages, message] })),

  appendStreamToken: (token) =>
    set((state) => ({
      streamingContent: state.streamingContent + token,
      isStreaming: true,
    })),

  finalizeStream: (fullResponse) =>
    set((state) => {
      const assistantMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: fullResponse,
        sql: state.currentSql ?? undefined,
        timestamp: Date.now(),
      };
      return {
        messages: [...state.messages, assistantMsg],
        streamingContent: "",
        isStreaming: false,
        currentSql: null,
        statusMessage: null,
      };
    }),

  setSql: (sql) => set({ currentSql: sql }),

  setStatus: (status) => set({ statusMessage: status }),

  setSessionId: (id) => {
    localStorage.setItem("sap_session_id", id);
    set({ sessionId: id });
  },

  setSelectedModel: (model) => set({ selectedModel: model }),

  setStreaming: (streaming) => set({ isStreaming: streaming }),

  setMessages: (messages) => set({ messages }),

  clearMessages: () =>
    set({ messages: [], streamingContent: "", currentSql: null, statusMessage: null }),
}));
```

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: Zustand stores for graph state and chat state"
```

---

### Task 18: Hooks and Utilities

**Files:**
- Create: `client/src/hooks/useWebSocket.ts`
- Create: `client/src/hooks/useGraph.ts`
- Create: `client/src/utils/formatters.ts`

- [ ] **Step 1: Create `client/src/hooks/useWebSocket.ts`**

```typescript
import { useCallback, useEffect, useRef } from "react";
import { useChatStore } from "../stores/chatStore";
import { useGraphStore } from "../stores/graphStore";
import type { WSResponse, ChatMessage } from "../types";

export function useWebSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout>>();
  const sessionIdRef = useRef<string | null>(null);
  const {
    addMessage,
    appendStreamToken,
    finalizeStream,
    setSql,
    setStatus,
    setSessionId,
    setStreaming,
    setMessages,
    sessionId,
    selectedModel,
  } = useChatStore();
  const { setHighlights } = useGraphStore();

  // Keep ref in sync to avoid reconnection loops from sessionId state changes
  sessionIdRef.current = sessionId;

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const sid = sessionIdRef.current;
    const params = sid ? `?session_id=${sid}` : "";
    const ws = new WebSocket(`ws://localhost:8000/ws/chat${params}`);

    ws.onopen = () => {
      wsRef.current = ws;
    };

    ws.onmessage = (event) => {
      const data: WSResponse = JSON.parse(event.data);

      switch (data.type) {
        case "session":
          if (data.session_id) setSessionId(data.session_id);
          break;
        case "history":
          if ((data as any).messages) {
            const restored: ChatMessage[] = (data as any).messages.map((m: any) => ({
              id: crypto.randomUUID(),
              role: m.role,
              content: m.content,
              timestamp: Date.now(),
            }));
            setMessages(restored);
          }
          break;
        case "status":
          setStatus(data.message ?? null);
          break;
        case "sql":
          setSql(data.query ?? null);
          break;
        case "stream":
          if (data.token) appendStreamToken(data.token);
          break;
        case "highlights":
          if (data.node_ids) setHighlights(data.node_ids);
          break;
        case "done":
          if (data.full_response) finalizeStream(data.full_response);
          break;
        case "error":
          finalizeStream(data.message ?? "An error occurred.");
          break;
      }
    };

    ws.onclose = () => {
      wsRef.current = null;
      setStreaming(false);
      setStatus(null);
      reconnectTimer.current = setTimeout(connect, 3000);
    };

    ws.onerror = () => ws.close();
  }, []);  // No sessionId dependency — uses ref to avoid reconnection loop

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [connect]);

  const sendQuery = useCallback(
    (message: string) => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

      const userMsg = {
        id: crypto.randomUUID(),
        role: "user" as const,
        content: message,
        timestamp: Date.now(),
      };
      addMessage(userMsg);
      setStreaming(true);

      wsRef.current.send(
        JSON.stringify({
          type: "query",
          message,
          model: selectedModel,
          conversation_id: crypto.randomUUID(),
        })
      );
    },
    [addMessage, setStreaming, selectedModel]
  );

  return { sendQuery, isConnected: wsRef.current?.readyState === WebSocket.OPEN };
}
```

- [ ] **Step 2: Create `client/src/hooks/useGraph.ts`**

```typescript
import { useCallback } from "react";
import { useGraphStore } from "../stores/graphStore";
import type { GraphNode, GraphEdge } from "../types";
import { NODE_COLORS } from "../types";

export function useGraph() {
  const { setGraphData, addExpandedNodes, addExpandedType, setLoading } =
    useGraphStore();

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/graph/summary");
      const data = await res.json();
      const nodes: GraphNode[] = data.nodes.map((n: GraphNode) => ({
        ...n,
        label: `${n.type} (${n.count})`,
        color: n.color || NODE_COLORS[n.type] || "#888",
      }));
      setGraphData(nodes, data.edges);
    } finally {
      setLoading(false);
    }
  }, [setGraphData, setLoading]);

  const expandType = useCallback(
    async (nodeType: string) => {
      setLoading(true);
      try {
        const res = await fetch(`/api/graph/nodes?type=${nodeType}&limit=50`);
        const data = await res.json();
        const color = NODE_COLORS[nodeType] || "#888";
        const newNodes: GraphNode[] = data.nodes.map((n: GraphNode) => ({
          ...n,
          color,
          label: n.id,
        }));
        const newEdges: GraphEdge[] = newNodes.map((n) => ({
          source: `TYPE:${nodeType}`,
          target: n.id,
          type: "INSTANCE_OF",
        }));
        addExpandedNodes(newNodes, newEdges);
        addExpandedType(nodeType);
      } finally {
        setLoading(false);
      }
    },
    [addExpandedNodes, addExpandedType, setLoading]
  );

  const expandNode = useCallback(
    async (nodeId: string) => {
      setLoading(true);
      try {
        const res = await fetch(`/api/graph/node/${encodeURIComponent(nodeId)}/neighbors`);
        const data = await res.json();
        const newNodes: GraphNode[] = data.neighbors.map((n: Record<string, unknown>) => ({
          id: n.id as string,
          type: (n.type as string) || "Unknown",
          color: NODE_COLORS[(n.type as string) || ""] || "#888",
          label: n.id as string,
        }));
        const newEdges: GraphEdge[] = data.neighbors.map((n: Record<string, unknown>) => {
          if (n.direction === "incoming") {
            return { source: n.id as string, target: nodeId, type: (n.edge_type as string) || "" };
          }
          return { source: nodeId, target: n.id as string, type: (n.edge_type as string) || "" };
        });
        addExpandedNodes(newNodes, newEdges);
      } finally {
        setLoading(false);
      }
    },
    [addExpandedNodes, setLoading]
  );

  const fetchNodeDetail = useCallback(async (nodeId: string) => {
    const res = await fetch(`/api/graph/node/${encodeURIComponent(nodeId)}`);
    return await res.json();
  }, []);

  return { fetchSummary, expandType, expandNode, fetchNodeDetail };
}
```

- [ ] **Step 3: Create `client/src/utils/formatters.ts`**

```typescript
export function formatTimestamp(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function truncateId(id: string, maxLen = 20): string {
  return id.length > maxLen ? id.slice(0, maxLen) + "…" : id;
}

export function formatNodeType(type: string): string {
  return type.replace(/([A-Z])/g, " $1").trim();
}
```

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat: WebSocket hook, graph data hook, and display formatters"
```

---

## Phase 6: Frontend Components

### Task 19: Header Component

**Files:**
- Create: `client/src/components/Header.tsx`

- [ ] **Step 1: Create `client/src/components/Header.tsx`**

```tsx
import { useEffect, useState } from "react";
import { useChatStore } from "../stores/chatStore";
import type { ModelOption } from "../types";

export function Header() {
  const { selectedModel, setSelectedModel } = useChatStore();
  const [models, setModels] = useState<ModelOption[]>([]);

  useEffect(() => {
    fetch("/api/models")
      .then((r) => r.json())
      .then((data) => setModels(data.models))
      .catch(() => {});
  }, []);

  return (
    <header className="h-12 bg-zinc-950/80 backdrop-blur-sm border-b border-zinc-800/50 flex items-center justify-between px-5 shrink-0">
      <div className="flex items-center gap-2 text-sm">
        <span className="text-zinc-500">Mapping</span>
        <span className="text-zinc-600">/</span>
        <span className="text-zinc-100 font-medium">Order to Cash</span>
      </div>

      <div className="flex items-center gap-3">
        <select
          value={selectedModel}
          onChange={(e) => setSelectedModel(e.target.value)}
          className="bg-zinc-900 border border-zinc-700/50 text-zinc-300 text-xs rounded-lg px-3 py-1.5 outline-none focus:border-indigo-500/50 transition-colors cursor-pointer"
        >
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
    </header>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "feat: Header component with model selector dropdown"
```

---

### Task 20: Graph Canvas and Node Detail

**Files:**
- Create: `client/src/components/GraphCanvas.tsx`
- Create: `client/src/components/NodeDetail.tsx`

- [ ] **Step 1: Create `client/src/components/NodeDetail.tsx`**

```tsx
import type { GraphNode } from "../types";
import { formatNodeType } from "../utils/formatters";

interface NodeDetailProps {
  node: GraphNode;
  connectionCount?: number;
  onClose: () => void;
}

const HIDDEN_KEYS = new Set(["id", "type", "color", "label", "x", "y", "vx", "vy", "fx", "fy", "count", "__indexColor", "index"]);
const MAX_VISIBLE_FIELDS = 10;

export function NodeDetail({ node, connectionCount, onClose }: NodeDetailProps) {
  const fields = Object.entries(node).filter(([key]) => !HIDDEN_KEYS.has(key));
  const visibleFields = fields.slice(0, MAX_VISIBLE_FIELDS);
  const hiddenCount = fields.length - visibleFields.length;

  return (
    <div className="absolute top-4 left-4 z-20 w-80 bg-zinc-900/90 backdrop-blur-xl border border-zinc-700/50 rounded-2xl shadow-2xl overflow-hidden">
      <div className="px-4 py-3 border-b border-zinc-800/50 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-zinc-100">
            {formatNodeType(node.type)}
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5 font-mono">{node.id}</p>
        </div>
        <button
          onClick={onClose}
          className="text-zinc-500 hover:text-zinc-300 transition-colors text-lg leading-none"
        >
          ×
        </button>
      </div>
      <div className="px-4 py-3 space-y-1.5 max-h-72 overflow-y-auto text-xs">
        {visibleFields.map(([key, value]) => (
          <div key={key} className="flex justify-between gap-3">
            <span className="text-zinc-500 shrink-0">{key}</span>
            <span className="text-zinc-300 text-right truncate font-mono">
              {typeof value === "object" ? JSON.stringify(value) : String(value ?? "—")}
            </span>
          </div>
        ))}
        {hiddenCount > 0 && (
          <p className="text-zinc-600 italic pt-1">
            +{hiddenCount} more fields
          </p>
        )}
      </div>
      <div className="px-4 py-2 border-t border-zinc-800/50 text-xs text-zinc-500">
        Connections: {connectionCount !== undefined ? connectionCount : "—"}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Create `client/src/components/GraphCanvas.tsx`**

```tsx
import { useCallback, useEffect, useRef, useState } from "react";
import ForceGraph2D from "react-force-graph-2d";
import { useGraphStore } from "../stores/graphStore";
import { useGraph } from "../hooks/useGraph";
import { NodeDetail } from "./NodeDetail";
import type { GraphNode } from "../types";

export function GraphCanvas() {
  const { nodes, edges, selectedNode, highlightedNodeIds, expandedTypes, selectNode } = useGraphStore();
  const { fetchSummary, expandType, expandNode, fetchNodeDetail } = useGraph();
  const graphRef = useRef<any>(null);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    if (highlightedNodeIds.size > 0 && graphRef.current) {
      const highlighted = nodes.filter((n) => highlightedNodeIds.has(n.id));
      if (highlighted.length > 0) {
        const first = highlighted[0];
        if (first.x !== undefined && first.y !== undefined) {
          graphRef.current.centerAt(first.x, first.y, 800);
          graphRef.current.zoom(2, 800);
        }
      }
    }
  }, [highlightedNodeIds, nodes]);

  const [connectionCount, setConnectionCount] = useState<number | undefined>();

  const handleNodeClick = useCallback(
    async (node: any) => {
      if (node.id?.startsWith("TYPE:")) {
        const nodeType = node.id.replace("TYPE:", "");
        if (!expandedTypes.has(nodeType)) {
          expandType(nodeType);
        }
        return;
      }
      const [detail, neighborsRes] = await Promise.all([
        fetchNodeDetail(node.id),
        fetch(`/api/graph/node/${encodeURIComponent(node.id)}/neighbors`).then(r => r.json()),
      ]);
      setConnectionCount(neighborsRes.count ?? 0);
      selectNode(detail);
    },
    [expandedTypes, expandType, fetchNodeDetail, selectNode]
  );

  const handleNodeDoubleClick = useCallback(
    (node: any) => {
      if (!node.id?.startsWith("TYPE:")) {
        expandNode(node.id);
      }
    },
    [expandNode]
  );

  const graphData = {
    nodes: nodes.map((n) => ({ ...n })),
    links: edges.map((e) => ({ source: e.source, target: e.target, type: e.type })),
  };

  const paintNode = useCallback(
    (node: any, ctx: CanvasRenderingContext2D) => {
      const isHighlighted = highlightedNodeIds.has(node.id);
      const isTypeNode = node.id?.startsWith("TYPE:");
      const radius = isTypeNode ? 8 : isHighlighted ? 5 : 3;
      const color = node.color || "#888";

      if (isHighlighted) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius + 4, 0, 2 * Math.PI);
        ctx.fillStyle = `${color}33`;
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.fill();

      if (isTypeNode && node.label) {
        ctx.font = "3px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = "#e4e4e7";
        ctx.fillText(node.label, node.x, node.y + radius + 2);
      }
    },
    [highlightedNodeIds]
  );

  return (
    <div className="relative flex-1 bg-[#050507]">
      <ForceGraph2D
        ref={graphRef}
        graphData={graphData}
        nodeCanvasObject={paintNode}
        nodePointerAreaPaint={(node: any, color: string, ctx: CanvasRenderingContext2D) => {
          const r = node.id?.startsWith("TYPE:") ? 8 : 4;
          ctx.beginPath();
          ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
          ctx.fillStyle = color;
          ctx.fill();
        }}
        linkColor={() => "#27272a"}
        linkWidth={0.5}
        linkDirectionalArrowLength={3}
        linkDirectionalArrowRelPos={1}
        onNodeClick={handleNodeClick}
        onNodeDblClick={handleNodeDoubleClick}
        backgroundColor="#050507"
        cooldownTicks={100}
      />
      {selectedNode && (
        <NodeDetail node={selectedNode} connectionCount={connectionCount} onClose={() => selectNode(null)} />
      )}
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: GraphCanvas with force-directed layout and NodeDetail popup"
```

---

### Task 21: Chat Components

**Files:**
- Create: `client/src/components/ChatMessage.tsx`
- Create: `client/src/components/ChatPanel.tsx`

- [ ] **Step 1: Create `client/src/components/ChatMessage.tsx`**

```tsx
import { useState } from "react";
import type { ChatMessage as ChatMessageType } from "../types";
import { formatTimestamp } from "../utils/formatters";

interface ChatMessageProps {
  message: ChatMessageType;
}

export function ChatMessage({ message }: ChatMessageProps) {
  const [sqlExpanded, setSqlExpanded] = useState(false);
  const isUser = message.role === "user";

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[85%] ${isUser ? "order-1" : ""}`}>
        <div
          className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
            isUser
              ? "bg-indigo-600/90 text-white rounded-br-md"
              : "bg-zinc-800/60 text-zinc-200 rounded-bl-md"
          }`}
        >
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>

        {message.sql && (
          <button
            onClick={() => setSqlExpanded(!sqlExpanded)}
            className="mt-1.5 text-xs text-zinc-500 hover:text-zinc-400 transition-colors flex items-center gap-1"
          >
            <span className="font-mono">SQL</span>
            <span>{sqlExpanded ? "▲" : "▼"}</span>
          </button>
        )}

        {message.sql && sqlExpanded && (
          <pre className="mt-1 text-xs font-mono bg-zinc-900/80 text-zinc-400 p-3 rounded-xl overflow-x-auto border border-zinc-800/50">
            {message.sql}
          </pre>
        )}

        <p className={`text-[10px] mt-1 ${isUser ? "text-right" : ""} text-zinc-600`}>
          {formatTimestamp(message.timestamp)}
        </p>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Create `client/src/components/ChatPanel.tsx`**

```tsx
import { useRef, useEffect, useState, type FormEvent } from "react";
import { useChatStore } from "../stores/chatStore";
import { useWebSocket } from "../hooks/useWebSocket";
import { ChatMessage } from "./ChatMessage";

export function ChatPanel() {
  const { messages, isStreaming, streamingContent, statusMessage, sessionId, setSessionId, clearMessages } = useChatStore();
  const { sendQuery } = useWebSocket();
  const [input, setInput] = useState("");
  const [showResumeBanner, setShowResumeBanner] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const storedSession = localStorage.getItem("sap_session_id");
    if (storedSession && messages.length === 0) {
      setShowResumeBanner(true);
    }
  }, []);

  const handleResumeSession = () => {
    setShowResumeBanner(false);
  };

  const handleNewSession = () => {
    localStorage.removeItem("sap_session_id");
    setSessionId("");
    clearMessages();
    setShowResumeBanner(false);
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    sendQuery(trimmed);
    setInput("");
  };

  return (
    <div className="w-[340px] bg-zinc-950/60 backdrop-blur-sm border-l border-zinc-800/50 flex flex-col shrink-0">
      <div className="px-4 py-3 border-b border-zinc-800/50">
        <h2 className="text-sm font-semibold text-zinc-100">Chat with Graph</h2>
        <p className="text-xs text-zinc-500 mt-0.5">Order to Cash</p>
      </div>

      {showResumeBanner && (
        <div className="px-4 py-3 bg-indigo-950/40 border-b border-indigo-800/30">
          <p className="text-xs text-zinc-300 mb-2">Continue previous session?</p>
          <div className="flex gap-2">
            <button
              onClick={handleResumeSession}
              className="text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1 rounded-lg transition-colors"
            >
              Yes, continue
            </button>
            <button
              onClick={handleNewSession}
              className="text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-3 py-1 rounded-lg transition-colors"
            >
              New session
            </button>
          </div>
        </div>
      )}

      {messages.length === 0 && !isStreaming && !showResumeBanner && (
        <div className="flex-1 flex items-center justify-center px-6">
          <div className="text-center">
            <div className="w-10 h-10 rounded-full bg-indigo-600/20 flex items-center justify-center mx-auto mb-3">
              <span className="text-indigo-400 text-lg">G</span>
            </div>
            <p className="text-sm text-zinc-400">Graph Agent</p>
            <p className="text-xs text-zinc-600 mt-1.5 leading-relaxed">
              Ask questions about the Order to Cash process. Try "Which products have the most billing documents?"
            </p>
          </div>
        </div>
      )}

      {(messages.length > 0 || isStreaming) && (
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
          {messages.map((msg) => (
            <ChatMessage key={msg.id} message={msg} />
          ))}

          {isStreaming && streamingContent && (
            <div className="flex justify-start">
              <div className="max-w-[85%] bg-zinc-800/60 text-zinc-200 px-4 py-2.5 rounded-2xl rounded-bl-md text-sm leading-relaxed">
                <p className="whitespace-pre-wrap">{streamingContent}</p>
                <span className="inline-block w-1.5 h-4 bg-indigo-400 animate-pulse ml-0.5 align-text-bottom" />
              </div>
            </div>
          )}

          {statusMessage && !streamingContent && (
            <div className="flex justify-center">
              <span className="text-xs text-zinc-500 bg-zinc-900/50 px-3 py-1 rounded-full">
                {statusMessage}
              </span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      )}

      <form onSubmit={handleSubmit} className="p-3 border-t border-zinc-800/50">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Analyze anything"
            disabled={isStreaming}
            className="flex-1 bg-zinc-900/80 border border-zinc-700/50 text-zinc-200 text-sm rounded-xl px-4 py-2.5 outline-none focus:border-indigo-500/50 transition-colors placeholder:text-zinc-600 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isStreaming || !input.trim()}
            className="bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-700 disabled:text-zinc-500 text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-colors"
          >
            Send
          </button>
        </div>
      </form>
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: ChatMessage and ChatPanel components with streaming support"
```

---

### Task 22: App Assembly and Styling

**Files:**
- Modify: `client/src/App.tsx`
- Modify: `client/src/main.tsx`
- Modify: `client/src/index.css`
- Modify: `client/index.html`

- [ ] **Step 1: Update `client/src/index.css`**

```css
@import "tailwindcss";
@import url("https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap");

body {
  font-family: "Plus Jakarta Sans", system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

code,
pre,
.font-mono {
  font-family: "JetBrains Mono", monospace;
}

::-webkit-scrollbar {
  width: 4px;
}

::-webkit-scrollbar-track {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  background: #27272a;
  border-radius: 2px;
}

::-webkit-scrollbar-thumb:hover {
  background: #3f3f46;
}
```

- [ ] **Step 2: Update `client/src/App.tsx`**

```tsx
import { Header } from "./components/Header";
import { GraphCanvas } from "./components/GraphCanvas";
import { ChatPanel } from "./components/ChatPanel";

function App() {
  return (
    <div className="h-screen flex flex-col bg-zinc-950 text-zinc-50 overflow-hidden">
      <Header />
      <div className="flex flex-1 overflow-hidden">
        <GraphCanvas />
        <ChatPanel />
      </div>
    </div>
  );
}

export default App;
```

- [ ] **Step 3: Update `client/index.html` title**

Change `<title>` to `SAP Graph Agent`.

- [ ] **Step 4: Verify full app renders**

Start both server and client:

```bash
# Terminal 1
cd server && uvicorn app.main:app --reload --port 8000

# Terminal 2
cd client && npm run dev
```

Open `http://localhost:5173`. Expected:
- Dark UI with header showing "Mapping / Order to Cash" and model dropdown
- Left panel shows force-directed graph with entity type nodes
- Right panel shows chat with welcome message
- Clicking a type node should expand to show individual entities
- Sending a chat message should route through the agent pipeline

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: assemble App layout with dark theme, fonts, and full component wiring"
```

---

## Phase 7: Integration Verification

### Task 23: End-to-End Smoke Test

- [ ] **Step 1: Verify REST APIs**

```bash
curl http://localhost:8000/api/health
curl http://localhost:8000/api/graph/summary
curl http://localhost:8000/api/models
curl http://localhost:8000/api/schema
curl "http://localhost:8000/api/graph/nodes?type=SalesOrder&limit=5"
```

Expected: all return valid JSON. Summary shows ~11 node types with counts. Schema shows 19 tables.

- [ ] **Step 2: Verify WebSocket + agent pipeline**

Open the app at `http://localhost:5173` and test these queries in the chat:

1. **SQL query**: "Which products are associated with the highest number of billing documents?"
   → Should show status updates → SQL block → natural language answer

2. **Graph traversal**: "Trace the full flow of sales order 740506"
   → Should show status → graph traversal → answer with highlighted nodes on canvas

3. **Rejection**: "What is the weather today?"
   → Should return domain restriction message

4. **Node interaction**: Click a type node to expand → click an individual node to see metadata popup → double-click to expand neighbors

- [ ] **Step 3: Final commit**

```bash
git add -A
git commit -m "chore: end-to-end integration verified"
```

---

## Task Summary

| Phase | Tasks | Description |
|-------|-------|-------------|
| 1. Setup | 1-2 | Git init, server scaffolding (pyproject.toml, .env), client scaffolding (Vite, Tailwind) |
| 2. Data | 3-5 | Pydantic settings, SQLite database, JSONL loader, NetworkX graph builder, graph manager |
| 3. Agent | 6-10 | LLM client factory, agent state, guardrails, router node, SQL node, graph traversal node |
| 4. Pipeline | 11-12 | Formatter node, LangGraph state machine |
| 5. Server | 13-15 | REST routes, WebSocket handler, FastAPI main with lifespan |
| 6. Frontend | 16-18 | TypeScript types, Zustand stores, hooks, utilities |
| 7. Components | 19-22 | Header, GraphCanvas, NodeDetail, ChatMessage, ChatPanel, App assembly |
| 8. Integration | 23 | End-to-end smoke test |
