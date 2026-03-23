# SAP Graph Agent

A full-stack context graph system with an LLM-powered natural language query interface for SAP Order-to-Cash (O2C) data. Ingest 19 JSONL entity types, query them via natural language, and explore relationships as an interactive force-directed graph.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        React Client                         │
│   GraphCanvas (70%)          ChatPanel (30%)                │
│   react-force-graph-2d       WebSocket streaming            │
│   Zustand (graph + chat)     Dynamic breadcrumb + stats     │
└───────────────────┬─────────────────────────────────────────┘
                    │  WebSocket /ws/chat
                    │  REST /api/*
┌───────────────────▼─────────────────────────────────────────┐
│                       FastAPI Server                        │
│                                                             │
│   Lifespan startup:                                         │
│     1. JSONL → SQLite (19 tables, WAL mode)                 │
│     2. SQLite → NetworkX DiGraph (17 node types)            │
│     3. Redis session store (Upstash, in-memory fallback)    │
│                                                             │
│   WebSocket handler → LangGraph agent pipeline              │
│                                                             │
│   ┌─────────────────────────────────────────────────────┐   │
│   │              LangGraph State Machine                │   │
│   │                                                     │   │
│   │  START → router ──→ sql_query ──→ formatter → END  │   │
│   │                 ├──→ graph_traversal ──┘            │   │
│   │                 ├──→ conversational ────────→ END   │   │
│   │                 └──→ rejected ──────────────→ END   │   │
│   └─────────────────────────────────────────────────────┘   │
│                                                             │
│   Data layer:  SQLite (sap_o2c.db)  +  NetworkX DiGraph     │
└─────────────────────────────────────────────────────────────┘
```

### Key Design Decisions

**Startup-time ingestion, not hot-loading.** The JSONL data is ingested from disk into SQLite once at server startup. Schema is inferred from the first record of each JSONL file. Subsequent restarts skip ingestion when tables already exist. This avoids repeated I/O and keeps the API latency predictable.

**Dual data stores for different query types.** SQLite handles structured queries (counts, aggregations, filtering). NetworkX handles graph traversal (flow tracing, path finding, relationship exploration). Two large tables — `product_storage_locations` (16.7K rows) and `product_plants` (3K rows) — are excluded from the in-memory graph since they are master-data lists with no O2C flow relevance; they remain queryable via SQL.

**LangGraph as the agent runtime.** The pipeline is a compiled `StateGraph` with typed state (`AgentState`). Each node is a pure `async` function. Conditional edges after the router drive branching — no monolithic if/else dispatcher. This makes each path independently testable and replaceable.

**WebSocket streaming over HTTP polling.** The frontend opens a single persistent WebSocket per session. The formatter node uses LangGraph's messages stream mode to emit tokens incrementally as the LLM generates them. The client renders tokens progressively in the chat panel.

---

## Database Choice

### SQLite (primary store)

- **Why SQLite, not Postgres:** The dataset is read-heavy, single-server, and loaded once. SQLite with WAL mode supports concurrent reads with zero operational overhead.
- **WAL mode:** Enabled on the write connection (`PRAGMA journal_mode=WAL`). Read queries open fresh URI-mode read-only connections (`file:sap_o2c.db?mode=ro`) so they never block writes.
- **Schema inference:** Column types are inferred from the first JSONL record (`bool → INTEGER`, `int → INTEGER`, `float → REAL`, else `TEXT`). Nested dicts/lists are serialised as JSON strings.
- **Row limits:** All SQL queries are capped at 1000 rows (`cursor.fetchmany(1000)`) to prevent runaway result sets.
- **Execution timeout:** SQL runs in a `ThreadPoolExecutor` and is cancelled via `asyncio.wait_for` after 5 seconds.

### NetworkX DiGraph (graph store)

- **Why in-memory:** The full O2C graph (17 entity types, ~hundreds of thousands of edges) fits comfortably in RAM and allows microsecond traversal without query parsing overhead.
- **Entity → node mapping:** Each entity row becomes a node with a typed ID prefix (e.g., `SO:740506`, `BILL:90504248`, `CUST:310000108`). Edges carry a `type` attribute (`DELIVERED_BY`, `BILLED_BY`, `POSTED_AS`, etc.).
- **Flow vs. master-data edges:** Only document-flow edge types (`SO_HAS_ITEM`, `DEL_HAS_ITEM`, `BILL_HAS_ITEM`, `DELIVERED_BY`, `BILLED_BY`, `POSTED_AS`, `CLEARED_BY`) are followed during trace operations. Master-data linkages (e.g., a product belonging to a plant) are stored as edges but excluded from flow traversals to prevent noise.

### Redis (session store)

- Conversation history per `session_id` is stored in Redis (Upstash via `REDIS_URL`).
- Falls back gracefully to an in-memory dict if Redis is unavailable — no startup failure.
- Session TTL: 24 hours.

---

## LLM Prompting Strategy

All LLM calls go through OpenRouter using `langchain-openai`'s `ChatOpenAI` with `openai_api_base` overridden. Temperature is fixed at `0` for deterministic routing and SQL generation.

### Model selection

The model is fixed to **`anthropic/claude-3.5-haiku`** (via OpenRouter) and is not user-configurable from the UI. The model ID travels through `AgentState` and is passed to `create_llm()` at each node. Unknown model IDs fall back to `DEFAULT_MODEL`.

### Router node — intent classification

A single-turn classification prompt categorises each query into one of four intents:

- `sql_query` — aggregations, counts, totals, filtering, rankings, listing records
- `graph_traversal` — tracing flows, finding paths, exploring connections, completeness checks
- `conversational` — greetings, clarifications, follow-ups that don't need data
- `rejected` — questions unrelated to SAP O2C data

The last 4 conversation turns are appended to the prompt so follow-up questions route correctly (e.g., "what about last year?" after an aggregation stays as `sql_query`). Unexpected outputs default to `sql_query`.

### SQL query node — schema-in-context

The full schema (19 tables, primary keys, foreign keys, column names and types) is embedded in the system prompt as a comment block. The LLM is asked to emit only a bare `SELECT` statement with no explanation. Post-processing strips markdown code fences if the model wraps the output.

On execution failure, the node performs one automatic retry: the original SQL, the SQLite error message, and the original question are sent back to the LLM with an instruction to fix the query. The retry result is also validated before execution.

### Graph traversal node — structured tool dispatch

The LLM is given a description of four available operations and their parameters, and instructed to respond with a JSON object only:

```json
{"operation": "trace_flow", "params": {"node_id": "SO:740506"}}
```

The node parses the JSON, dispatches to the matching Python function, and returns results. No free-form code execution — the operation set is fixed and the parameters are validated before use.

Available operations:

| Operation | Description |
|---|---|
| `trace_flow(node_id)` | Walk the full O2C chain from a node, depth-first on flow edges |
| `find_neighbors(node_id, depth)` | BFS neighbourhood within N hops |
| `find_incomplete_flows(entity_type)` | Find entities missing expected downstream types |
| `find_path(source_id, target_id)` | Shortest path on the undirected projection |

### Formatter node — streaming NL response

After SQL or graph traversal, the formatter node receives the raw results and the original question, and produces a natural language answer. The system prompt instructs the model to reference only actual data from the results (never hallucinate values), summarise large result sets, and use full entity IDs. This node runs with `streaming=True` so tokens are emitted incrementally to the WebSocket client.

The formatter also extracts node ID mentions from its own output (regex over known prefixes) to drive graph highlight animations on the frontend.

---

## Guardrails

### SQL injection and DDL prevention

`guardrails.validate_sql()` is called on every LLM-generated SQL string before execution (including the retry). It enforces:

- **SELECT-only:** Query must start with `SELECT` or `WITH` (CTEs). Any other statement type is rejected.
- **No multi-statement:** Semicolons anywhere in the query are rejected.
- **Blocked keyword patterns:** `DROP`, `ALTER`, `CREATE`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `ATTACH`, `PRAGMA`, `load_extension` — all rejected via regex.
- **Table allow-list:** Referenced tables are extracted and checked against the 19 known O2C tables. Any reference to an unlisted table (e.g., `sqlite_master`, `pragma_table_info`) is rejected.

Validation errors are surfaced to the user as a clear message, not a stack trace.

### Off-topic rejection

The router node classifies queries against the SAP O2C domain. Any query that does not relate to orders, deliveries, billing, payments, customers, products, plants, or journal entries routes to `rejection_node`, which returns a fixed message without invoking any data layer.

### Graph traversal bounds

- `MAX_TRACE_DEPTH = 6` — trace_flow and incomplete-flow checks stop descending after 6 hops.
- `MAX_TRACE_NODES = 100` — trace_flow aborts early once 100 nodes are visited, preventing runaway walks on densely connected subgraphs.

### Model allow-list

`create_llm()` validates the requested model ID against `AVAILABLE_MODELS`. Unknown IDs fall back to `DEFAULT_MODEL` rather than forwarding arbitrary model strings to OpenRouter.

### Read-only database connections

All query execution uses `get_read_connection()`, which opens the database in URI read-only mode (`?mode=ro`). Even if the guardrails were bypassed, the SQLite connection itself cannot execute writes.

---

## Quick start

### Server

```bash
cd server
cp .env.example .env          # fill in OPENROUTER_API_KEY, REDIS_URL, DATA_DIR
pip install -e .
uvicorn app.main:app --reload
```

### Client

```bash
cd client
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

### Environment variables

| Variable | Description |
|---|---|
| `OPENROUTER_API_KEY` | OpenRouter API key (`sk-or-v1-...`) |
| `REDIS_URL` | Upstash Redis URL (optional — falls back to in-memory) |
| `DATA_DIR` | Path to the folder containing 19 JSONL entity subfolders |
| `DEFAULT_MODEL` | Default LLM model ID (default: `anthropic/claude-3.5-haiku`) |
| `DB_PATH` | SQLite database file path (default: `sap_o2c.db`) |
| `SQL_TIMEOUT` | Max seconds for a SQL query (default: `5`) |
| `SQL_MAX_ROWS` | Max rows returned per query (default: `1000`) |

---

## Tech stack

| Layer | Technology |
|---|---|
| Backend framework | FastAPI + uvicorn |
| Agent runtime | LangGraph |
| LLM access | langchain-openai → OpenRouter |
| Structured storage | SQLite (WAL mode) |
| Graph engine | NetworkX DiGraph |
| Session store | Redis / Upstash |
| Frontend framework | React 18 + TypeScript + Vite |
| State management | Zustand |
| Graph rendering | react-force-graph-2d |
| Styling | Tailwind CSS |
