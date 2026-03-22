# SAP Graph Agent — Design Specification

## Overview

A context graph system with an LLM-powered query interface for SAP Order-to-Cash (O2C) data. The system ingests fragmented business data (orders, deliveries, invoices, payments) into a unified graph, visualizes it in a web UI, and provides a natural language chat interface that translates user queries into structured SQL or graph traversal operations.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | FastAPI (Python 3.11+) |
| Agent | LangGraph with multi-node pipeline |
| LLM | OpenRouter (configurable model) |
| Database | SQLite (structured queries) + NetworkX (graph operations) |
| Session Store | Redis (conversation persistence) |
| Frontend | React + TypeScript |
| State Management | Zustand |
| Styling | Tailwind CSS |
| Graph Visualization | react-force-graph-2d |
| Communication | WebSocket (streaming tokens) |

## Project Structure

```
sap-graph-agent/
├── server/
│   ├── app/
│   │   ├── main.py                     # FastAPI entrypoint, WebSocket endpoint
│   │   ├── core/
│   │   │   ├── settings.py             # Pydantic settings
│   │   │   └── database.py             # SQLite connection, schema bootstrap
│   │   ├── ingestion/
│   │   │   ├── loader.py               # JSONL → SQLite ingestion
│   │   │   └── graph_builder.py        # SQLite → NetworkX graph construction
│   │   ├── agent/
│   │   │   ├── graph.py                # LangGraph state machine definition
│   │   │   ├── state.py                # Pydantic state model
│   │   │   ├── nodes/
│   │   │   │   ├── router.py           # Intent classification
│   │   │   │   ├── sql_query.py        # NL-to-SQL generation + execution
│   │   │   │   ├── graph_traversal.py  # NetworkX operations
│   │   │   │   └── formatter.py        # Results → NL + node highlights
│   │   │   └── guardrails.py           # Domain validation
│   │   ├── graph/
│   │   │   ├── manager.py              # NetworkX graph singleton
│   │   │   └── models.py               # Node/Edge type definitions
│   │   ├── api/
│   │   │   ├── websocket.py            # WebSocket handler with streaming
│   │   │   └── routes.py               # REST endpoints (graph data, health)
│   │   └── llm/
│   │       └── client.py               # OpenRouter ChatOpenAI factory
│   ├── pyproject.toml
│   └── .env.example
├── client/
│   ├── src/
│   │   ├── App.tsx
│   │   ├── components/
│   │   │   ├── GraphCanvas.tsx          # react-force-graph-2d wrapper
│   │   │   ├── NodeDetail.tsx           # Metadata popup on node click
│   │   │   ├── ChatPanel.tsx            # Chat sidebar
│   │   │   ├── ChatMessage.tsx          # Individual message bubble
│   │   │   └── Header.tsx              # Top nav bar
│   │   ├── stores/
│   │   │   ├── graphStore.ts            # Graph data, selected node, highlights
│   │   │   └── chatStore.ts             # Messages, WebSocket connection
│   │   ├── hooks/
│   │   │   ├── useWebSocket.ts          # WebSocket connection + message handling
│   │   │   └── useGraph.ts              # Graph data fetching + node expansion
│   │   ├── types/
│   │   │   └── index.ts                 # Shared type definitions
│   │   └── utils/
│   │       └── formatters.ts            # Message formatting helpers
│   ├── package.json
│   ├── tailwind.config.js
│   └── tsconfig.json
```

## Data Layer

### Dataset

Source: `/Users/arnabh/Downloads/sap-o2c-data/` — 19 entity types in JSONL format, ~21K total records.

Core O2C flow: Sales Orders (100) → Deliveries (86 headers, 137 items) → Billing Documents (163 headers, 245 items) → Journal Entries (123) → Payments (120).

Master data: 8 customers, 69 products, 44 plants, plus supporting entities.

### SQLite Schema

Each JSONL entity maps to a SQLite table with columns matching the JSON fields. Tables preserve the original SAP field names (camelCase).

Core tables:
- `sales_order_headers` — PK: salesOrder, FK: soldToParty → business_partners
- `sales_order_items` — PK: (salesOrder, salesOrderItem), FK: material → products, productionPlant → plants
- `sales_order_schedule_lines` — PK: (salesOrder, salesOrderItem, scheduleLine)
- `outbound_delivery_headers` — PK: deliveryDocument
- `outbound_delivery_items` — PK: (deliveryDocument, deliveryDocumentItem), FK: referenceSdDocument → sales_order_items
- `billing_document_headers` — PK: billingDocument, FK: soldToParty → business_partners, accountingDocument → journal entries
- `billing_document_items` — PK: (billingDocument, billingDocumentItem), FK: referenceSdDocument → outbound_delivery_items
- `billing_document_cancellations` — PK: billingDocument
- `journal_entry_items` — PK: (accountingDocument, accountingDocumentItem), FK: referenceDocument → billing_document_headers
- `payments` — PK: (companyCode, fiscalYear, accountingDocument, accountingDocumentItem), FK: clearingAccountingDocument → journal_entry_items

Master data tables:
- `business_partners` — PK: businessPartner (alt key: customer)
- `business_partner_addresses` — PK: (businessPartner, addressId)
- `customer_company_assignments` — PK: (customer, companyCode)
- `customer_sales_area_assignments` — PK: (customer, salesOrganization, distributionChannel, division)
- `plants` — PK: plant
- `products` — PK: product
- `product_descriptions` — PK: (product, language)
- `product_plants` — PK: (product, plant)
- `product_storage_locations` — PK: (product, plant, storageLocation)

### NetworkX Graph

Built from SQLite at application startup. The graph is **read-only after construction** — no mutations at runtime. This makes concurrent reads safe without locking.

**Node ID format**: `{EntityTypePrefix}:{primary_key_value}`. For composite keys, join with `-`.
- Examples: `SO:4500000123`, `SOI:4500000123-10`, `DEL:8000012345`, `BILL:9100000456`, `JE:9400635958`, `PAY:1400000789`, `CUST:1000001`, `PROD:MZ-FG-R100`, `PLANT:1010`
- Prefixes: SO (SalesOrder), SOI (SalesOrderItem), SOSL (ScheduleLine), DEL (Delivery), DELI (DeliveryItem), BILL (BillingDocument), BILLI (BillingDocumentItem), JE (JournalEntry), PAY (Payment), CUST (Customer), PROD (Product), PLANT (Plant)

**Node types**: SalesOrder, SalesOrderItem, Delivery, DeliveryItem, BillingDocument, BillingDocumentItem, JournalEntry, Payment, Customer, Product, Plant

**Edge types** (derived from foreign keys):
- SalesOrder → HAS_ITEM → SalesOrderItem
- SalesOrderItem → DELIVERED_BY → DeliveryItem (via referenceSdDocument)
- Delivery → HAS_ITEM → DeliveryItem
- DeliveryItem → BILLED_BY → BillingDocumentItem (via referenceSdDocument)
- BillingDocument → HAS_ITEM → BillingDocumentItem
- BillingDocument → POSTED_AS → JournalEntry (via accountingDocument)
- JournalEntry → CLEARED_BY → Payment (via clearingAccountingDocument)
- SalesOrder → SOLD_TO → Customer
- SalesOrderItem → CONTAINS_PRODUCT → Product
- DeliveryItem → SHIPPED_FROM → Plant

Each node stores its full metadata (all JSON fields) as attributes.

## Agent Pipeline (LangGraph)

### State Model

```python
class AgentState(TypedDict):
    user_query: str                    # Raw user input
    session_id: str                    # Session identifier for Redis persistence
    intent: str                        # "sql_query" | "graph_traversal" | "rejected"
    sql_query: str | None              # Generated SQL
    sql_results: list[dict] | None     # Query results
    traversal_results: dict | None     # Graph traversal output
    highlighted_nodes: list[str]       # Node IDs to highlight in UI
    response: str                      # Final natural language answer
    error: str | None                  # Error message if any
    conversation_history: list[dict]   # Chat history (last 20 messages, sliding window)
```

### Pipeline Flow

```
START → Router Node → (conditional edge)
                    → SQL Query Node → Formatter Node → END
                    → Graph Traversal Node → Formatter Node → END
                    → Guardrail Rejection → END
```

**Router Node**: LLM classifies user query into one of 3 intents:
- `sql_query`: Aggregations, counts, filtering, comparisons
- `graph_traversal`: Flow tracing, path finding, completeness checks
- `rejected`: Off-topic queries outside SAP O2C domain

**SQL Query Node**:
- Receives full DB schema as context
- LLM generates SQL (SELECT only — validated before execution)
- Executes against SQLite
- Table whitelist enforced (only the 19 dataset tables)

**Graph Traversal Node**:
- For flow tracing, path finding, relationship exploration
- LLM selects from a fixed set of operations (not arbitrary code):
  - `trace_flow(entity_type, entity_id)` — follow the full O2C chain from/to a specific entity
  - `find_neighbors(entity_type, entity_id, depth=1)` — get directly connected nodes
  - `find_incomplete_flows(flow_type)` — identify orders/deliveries/billings with missing downstream links
  - `find_path(source_type, source_id, target_type, target_id)` — shortest path between two entities
- Returns paths, connected nodes with metadata

**Formatter Node**:
- Takes raw results (SQL rows or graph paths)
- LLM generates natural language answer
- Extracts entity IDs from results → highlighted_nodes list
- Streams response tokens via WebSocket

### Guardrails

**SQL Security**:
- SQLite connection opened in read-only mode (`file:db?mode=ro` URI)
- Multi-statement execution disabled (no semicolons allowed in generated SQL)
- `ATTACH`, `load_extension`, and PRAGMA commands blocked via regex validation
- Only SELECT statements allowed — validated before execution
- Table whitelist enforced (only the 19 dataset tables)
- Query timeout: 5 seconds max execution time
- Row limit: 1000 rows max per query result

**Domain Restriction**:
- Router rejects off-topic with "This system is designed to answer questions related to the SAP Order-to-Cash dataset only."

**Response Grounding**:
- Formatter references actual query results, not hallucinated data

**Graph Traversal Security**:
- LLM selects from a fixed set of operations (see Graph Traversal Node below), not arbitrary code execution
- Operations are parameterized: the LLM provides entity type + ID + operation name, not Python code

## WebSocket Protocol

Endpoint: `ws://localhost:8000/ws/chat?session_id={optional_session_id}`

### Client → Server

```json
{"type": "query", "message": "...", "conversation_id": "uuid"}
```

### Server → Client

```json
// Status updates
{"type": "status", "status": "routing|generating_sql|querying|traversing|formatting", "message": "..."}

// SQL transparency
{"type": "sql", "query": "SELECT ..."}

// Token streaming
{"type": "stream", "token": "The"}

// Node highlights for graph
{"type": "highlights", "node_ids": ["SO-123", "BILL-456"]}

// Completion
{"type": "done", "full_response": "The product with the most..."}

// Error
{"type": "error", "message": "Failed to execute query"}
```

## Session Persistence

- **Redis** stores conversation history keyed by `session:{session_id}` with 24-hour TTL
- **Fallback**: If Redis is unavailable, fall back to in-memory dict for session storage (logged as warning at startup). This keeps local development zero-dependency.
- **WebSocket** accepts optional `session_id` query parameter
- **Client localStorage** stores the last `session_id`
- **On page load**: If session_id exists in localStorage, prompt "Continue previous session?" — Yes hydrates from Redis, No creates new session
- **On each exchange**: conversation history written to Redis so refreshes don't lose context

## Error Handling

Each pipeline node can fail. Defined behaviors:

| Failure | Behavior |
|---------|----------|
| LLM call fails (timeout, rate limit) | Return error message to user: "I'm having trouble processing your request. Please try again." |
| Generated SQL has syntax error | Re-attempt once with the error message fed back to the LLM. If second attempt fails, return error. |
| SQL execution timeout (>5s) | Return: "The query was too complex. Try narrowing your question." |
| Graph traversal — node not found | Return: "Could not find entity {id} in the graph." |
| WebSocket disconnects mid-stream | Client reconnects with same session_id, no replay of partial response (user re-sends query). |
| Redis unavailable | Graceful degradation to in-memory storage for that session. |

## Frontend Design

### Layout

Split-panel layout matching the reference design:
- **Left (~70%)**: Graph canvas with force-directed layout (react-force-graph-2d)
- **Right (~30%)**: Chat panel with message history and input box
- **Top**: Header bar with "Mapping / Order to Cash" breadcrumb and graph controls

### Graph Canvas

- Force-directed layout with physics simulation
- Nodes colored by entity type:
  - SalesOrder: blue
  - Delivery: green
  - BillingDocument: orange
  - JournalEntry: indigo
  - Payment: purple
  - Customer: red
  - Product: teal
  - Plant: amber
- Click node: metadata popup showing entity type, all fields, connection count
- Double-click node: expand to show connected nodes (lazy-loaded from backend)
- Highlighted nodes (from chat responses): pulse/glow animation, camera pans to center them
- Zoom/pan controls

### Chat Panel

- Message bubbles: agent messages left-aligned, user messages right-aligned
- Streaming indicator during token generation
- Status messages shown as subtle system messages
- SQL query shown in a collapsible code block when generated
- Input box with Send button at bottom
- Session resume banner on page load when previous session detected

### Zustand Stores

- **graphStore**: nodes, edges, selectedNode, highlightedNodeIds, expandedNodes, graph fetching actions
- **chatStore**: messages, isStreaming, sessionId, WebSocket connection management, send/receive actions

## API Endpoints (REST)

In addition to the WebSocket:

- `GET /api/health` — Health check
- `GET /api/graph/summary` — Aggregated graph: one node per entity type with counts and inter-type edge counts (for initial overview)
- `GET /api/graph/nodes?type={entity_type}&limit=50&offset=0` — Paginated nodes by type (for drilling into a specific entity type)
- `GET /api/graph/node/{node_id}` — Single node metadata
- `GET /api/graph/node/{node_id}/neighbors` — Connected nodes (for expansion on double-click)
- `GET /api/schema` — Database schema info (for debugging/transparency)

The initial graph view shows an overview with entity-type-level nodes (e.g., "SalesOrder (100)", "Delivery (86)") connected by aggregated relationship edges. Clicking an entity-type node expands to show individual nodes of that type. Double-clicking an individual node shows its neighbors. This prevents loading 21K+ nodes at once.

## Example Queries the System Handles

1. "Which products are associated with the highest number of billing documents?" → SQL query with JOIN and GROUP BY
2. "Trace the full flow of billing document 91150187" → Graph traversal: find all paths from sales order through delivery, billing, journal entry, payment
3. "Find sales orders with incomplete flows" → Graph traversal: identify orders missing delivery, billing, or payment edges
4. "Show me all orders for customer X" → SQL query with filter
5. "What is the total revenue by sales organization?" → SQL aggregation
6. "Which deliveries have no corresponding billing document?" → Graph traversal or SQL LEFT JOIN with NULL check
