# Smart Admin — Architecture Plan

## 1. Directory Structure

```
smart-admin/
  jo.toml                    # Jo manifest
  requirements.txt           # Python deps (sqlglot, bcrypt, …)
  .env.example
  AGENT.md                   # System prompt with schema docs (auto-generated at startup)

  src/
    Main.jo                  # HTTP server bootstrap + first-run Bootstrap
    Server.jo                # Route dispatcher (login, /api/turn, /api/session, /admin/*)
    Session.jo               # Per-session: auth state, context, SqlCap instance
    Auth.jo                  # Credential verification, session token issuance
    DbConfig.jo              # DSN + driver type from .env
    DbAdapter.jo             # Interface: execute(), introspect()
    DbAdapterImpl.jo         # Concrete impl (SQLite first, PG/MySQL later)
    SchemaLoader.jo          # Introspects target DB → separates app vs business tables
    Bootstrap.jo             # Creates _sa_* tables + seeds admin account on first run
    Privilege.jo             # Reads/writes _sa_table_privileges
    AdminApi.jo              # /admin/* routes — user and privilege management
    SqlCapImpl.jo            # Trusted driver-side SqlCap (takes DbAdapter + loaded schema)
    WebInteract.jo           # SSE streaming Interact impl
    TurnView.jo              # Turn → JSON events for the frontend

  sandbox/
    jo.toml
    caps/
      SqlCap.jo              # Pure capability interface (no FFI)
    guest/
      Guest.jo               # runTask(sql: SqlCap) — what LLM code runs against
    run.sh                   # Optional: drop privileges via uid/bwrap

  assets/
    index.html               # Split-pane UI shell + admin panel
    app.js                   # Chat pane, data pane, SQL inspector, admin panel

  skills/
    sql-api.md               # Docs for SqlCap methods the LLM can use
    examples.md              # Example Jo programs using SqlCap
    # schema.md is gone — replaced by dynamic generation at startup
```

---

## 2. Single Target Database Model

Everything lives in one configurable database (DSN set in `.env`). The app bootstraps its own tables into it on first run.

### Two kinds of tables

| Kind | Prefix | Managed by | Exposed via SqlCap |
|---|---|---|---|
| App-owned | `_sa_` | This app (bootstrapped) | Never |
| Business | _(none)_ | Pre-existing in target DB | Yes, dynamically loaded |

The `_sa_` prefix acts as a namespace. `SchemaLoader` excludes any table starting with `_sa_` from what the LLM can see or query.

### App-owned tables (`_sa_` prefix)

```sql
-- Auth
CREATE TABLE _sa_users (
  id            INTEGER PRIMARY KEY,
  username      TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,        -- bcrypt
  role          TEXT NOT NULL DEFAULT 'viewer'  -- viewer | editor | admin
);

-- Fine-grained privilege per user per business table
CREATE TABLE _sa_table_privileges (
  user_id     INTEGER REFERENCES _sa_users(id) ON DELETE CASCADE,
  table_name  TEXT NOT NULL,
  can_read    INTEGER NOT NULL DEFAULT 1,
  can_write   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, table_name)
);

-- Immutable audit trail
CREATE TABLE _sa_audit_log (
  id          INTEGER PRIMARY KEY,
  user_id     INTEGER REFERENCES _sa_users(id),
  session_id  TEXT,
  sql_text    TEXT NOT NULL,
  op_type     TEXT,             -- SELECT | DML | BLOCKED
  tables_used TEXT,             -- JSON array
  executed_at TEXT DEFAULT (datetime('now')),
  success     INTEGER,
  row_count   INTEGER,
  error_text  TEXT
);
```

### Business tables

Discovered dynamically at startup via `SchemaLoader`. The app never touches their schema — it only queries or mutates them through `SqlCap`.

---

## 3. Configuration (`.env`)

```
# Target database
DB_DSN=sqlite:///data/myapp.db      # or postgres://user:pass@host/db

# Admin seed account (used on first run only)
SA_ADMIN_USERNAME=admin
SA_ADMIN_PASSWORD=changeme
```

---

## 4. First-Run Bootstrap Sequence (`Bootstrap.jo`)

On startup, `Bootstrap.jo` runs before any request is served:

1. Connect to target DB via `DbAdapterImpl`
2. Create `_sa_users`, `_sa_table_privileges`, `_sa_audit_log` if they don't exist
3. If `_sa_users` is empty, seed admin account from `SA_ADMIN_USERNAME` / `SA_ADMIN_PASSWORD` in `.env`
4. Call `SchemaLoader.load()` — introspect target DB, cache business table schemas (excluding `_sa_*`)
5. Generate `AGENT.md` from loaded schema (replaces static file)
6. Server starts accepting requests

---

## 5. Default Privileges

- New users created by an admin start with **read access to all current business tables** (`can_read=1`, `can_write=0` for each discovered table)
- Admin can then revoke specific tables or grant write access per table
- Schema is loaded at startup; if business tables change, restart to reload

---

## 6. SQL Scoping — Security Model (unchanged in principle)

Harpe's compile-time sandboxing prevents guest code from importing the DB driver directly. `SqlCapImpl` adds a runtime second layer.

### SqlCap Interface (sandbox/caps/SqlCap.jo)

```
interface SqlCap
  def allowedTables(): List[String]
  def tableSchema(table: String): String    // DDL from SchemaLoader cache
  def query(sql: String): SqlResult         // SELECT + aggregations
  def mutate(sql: String): SqlResult        // INSERT / UPDATE only
end

type SqlResult =
  | SqlOk(columns: List[String], rows: List[List[String]], rowCount: Int)
  | SqlErr(message: String)
```

### SqlCapImpl — Two-Layer Enforcement

**Layer 1 — Privilege check (at session start):**
Read `_sa_table_privileges` for this user → construct `SqlCapImpl` with `allowedRead` and `allowedWrite` sets. Guest receives this instance and cannot construct another.

**Layer 2 — SQL AST validation (per call):**
1. Parse SQL with `sqlglot` → extract all table references (including subqueries, CTEs, UNIONs)
2. Assert every table is in `allowedRead` / `allowedWrite`
3. Assert no `_sa_*` tables referenced (double-guard against namespace leakage)
4. Assert no DDL tokens (`CREATE`, `DROP`, `ALTER`, `PRAGMA`, `ATTACH`)
5. Assert `query()` is SELECT-only; `mutate()` is INSERT/UPDATE only
6. FAIL → `SqlErr` + `BLOCKED` entry in `_sa_audit_log`
7. PASS → execute via `DbAdapter` + audit entry + return `SqlOk`

### Attack Vector Coverage

| Attack vector | How it's stopped |
|---|---|
| LLM writes `import sqlite3` | Won't compile — DB driver not a declared capability |
| LLM queries business table without privilege | `SqlCapImpl` rejects: table not in `allowedRead` |
| LLM queries `_sa_users` directly | Rejected: `_sa_*` tables blocked at AST layer |
| LLM writes `DROP TABLE` | Blocked: DDL detected in AST |
| LLM uses UNION to smuggle unauthorized table | `sqlglot` extracts all table refs including in subqueries |
| LLM mutates without write privilege | Blocked: table not in `allowedWrite` |

---

## 7. Admin API (`AdminApi.jo`)

Only accessible to users with `role = 'admin'`. Separate from the agent chat flow.

```
GET  /admin/users                  — list all users
POST /admin/users                  — create user (defaults: role=viewer, read on all tables)
DELETE /admin/users/:id            — remove user

GET  /admin/tables                 — list discovered business tables (from SchemaLoader cache)

GET  /admin/privileges/:user_id    — get all privileges for a user
PUT  /admin/privileges/:user_id    — set privileges (full replacement)
```

Admin panel is a separate section in the UI, visible only when `role = 'admin'`.

---

## 8. Turn Flow (per user message)

```
User types message
    │
    ▼
POST /api/turn  (session cookie verified → loads SqlCapImpl for this user)
    │
    ▼
Agent.ask(message, tools=[runCode, skillsList, skillsRead], context=session.ctx)
    │
    ▼  (model decides to call runCode)
Guest Jo program compiled against:
    sandbox/caps/SqlCap.jo   ← type interface only
    (no DB driver, no fs, no network)
    │
    ▼
Guest calls sql.query("SELECT ...")
    │
    ▼
SqlCapImpl.query():
    parse → validate tables → validate op type → execute via DbAdapter → audit log
    │
    ▼
SqlOk(columns, rows, rowCount) returned to guest
    │
    ▼
Guest formats result, returns to Agent
    │
    ▼
SSE stream → frontend:
    event: tool_call   { name: "runCode", code: "..." }  → SQL inspector
    event: tool_result { columns, rows }                 → data pane
    event: text        { content: "..." }                → chat pane
```

---

## 9. Web UI Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  Smart Admin                    [alice · viewer]    [Sign out]  │
├──────────────────────────────┬──────────────────────────────────┤
│  CHAT PANE                   │  DATA PANE                       │
│                              │                                  │
│  ● alice                     │  ┌──────────────────────────┐   │
│  Show me low-stock products  │  │ name    │ sku  │ stock    │   │
│                              │  │ Widget A│ W001 │ 3        │   │
│  ● agent                     │  │ Gadget B│ G042 │ 7        │   │
│  Found 2 products with stock │  └──────────────────────────┘   │
│  below 10. Widget A (3 left) │                                  │
│  and Gadget B (7 left).      │  ┌── Executed SQL ──────────┐   │
│                              │  │ SELECT name, sku, stock   │   │
│  ▶ SQL  [collapsed toggle]   │  │ FROM products             │   │
│                              │  │ WHERE stock < 10          │   │
│  ────────────────────────    │  │ ORDER BY stock            │   │
│  [  Ask anything...      ]   │  └──────────────────────────┘   │
│                         [▶]  │                                  │
└──────────────────────────────┴──────────────────────────────────┘
```

Admin panel (visible to admin role only):

```
┌─────────────────────────────────────────────────────────────────┐
│  Smart Admin                    [admin · admin]     [Sign out]  │
├─────────────────────────────────────────────────────────────────┤
│  ADMIN  |  Users  |  Privileges                                 │
├──────────────────────────────┬──────────────────────────────────┤
│  USERS                       │  PRIVILEGES — alice              │
│                              │                                  │
│  alice   viewer  [Edit]      │  Table         Read    Write     │
│  bob     editor  [Edit]      │  products       ✓       ✓        │
│  [+ Add user]                │  orders         ✓       ✗        │
│                              │  categories     ✓       ✗        │
│                              │  [Save changes]                  │
└──────────────────────────────┴──────────────────────────────────┘
```

---

## 10. Key Implementation Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Database model | Single target DB | No separate admin DB — simpler ops, one connection |
| App table namespace | `_sa_` prefix | Self-documenting, easy to filter in `SchemaLoader` |
| Admin bootstrap | Seed from `.env` on first run | No CLI tooling needed; credentials rotated after setup |
| Default privileges | Read-all business tables | Least friction for new users; admin revokes as needed |
| Schema refresh | Restart-to-reload (v1) | Keeps `SchemaLoader` simple; good enough for v1 |
| SQL parser | `sqlglot` (Python) | Handles subqueries, CTEs, UNIONs; easy FFI |
| Password hashing | `bcrypt` | Standard, no key management needed |
| Session tokens | Random 32-byte hex in signed cookie | Stateless-ish; stored in `_sa_sessions` for revocation |
| Streaming | SSE (Server-Sent Events) | No WebSocket upgrade needed; fits harpe web template |
| Row-level security | Phase 2 | Complex for v1 |
| Chart rendering | Phase 2 | Plain table view sufficient for v1 |

---

## 11. Local Development Setup

### Prerequisites
- `sqlite3` CLI (pre-installed on macOS)
- Jo toolchain (`jo`)
- Python 3 (for `sqlglot`, `bcrypt` deps)

### Quick start

```sh
git clone <repo>
cd smart-admin
make dev        # copies .env.example → .env, seeds DB, starts server
```

`make dev` will exit after creating `.env` the first time — add your `ANTHROPIC_API_KEY` then re-run.

### What gets created on first run

| File | Created by | Tracked in git |
|---|---|---|
| `.env` | `make dev` (copy of `.env.example`) | No |
| `data/local.db` | `make seed` (applies `data/seed.sql`) | No (`.gitignore`) |
| `_sa_*` tables | `Bootstrap.jo` at server startup | — (inside DB) |
| Admin account | `Bootstrap.jo` from `.env` vars | — (inside DB) |

### Other make targets

```sh
make seed    # (re)apply data/seed.sql to data/local.db without restarting
make reset   # delete data/local.db and re-seed from scratch
```

### Local DB schema (seed data)

`data/seed.sql` creates a sample product catalog — the default business tables for local testing:

- `categories` — 4 rows (Electronics, Accessories, Cables, Storage)
- `products` — 7 rows with varying stock levels (including out-of-stock items for testing)
- `pricing_tiers` — volume pricing for 4 products
- `orders` — 8 rows across multiple statuses (pending, fulfilled, cancelled)

To use a different target DB locally (e.g. a local Postgres), update `DB_DSN` in `.env`. `make seed` only applies to SQLite; for other drivers, seed the DB manually.

---

## 12. Bootstrap Sequence (Implementation Order)

1. `jo new smart-admin --template typescope/harpe:web`
2. Add `sqlglot`, `bcrypt` to `requirements.txt`; add `.env.example`
3. Write `DbAdapter.jo` interface + `DbAdapterImpl.jo` (SQLite first)
4. Write `Bootstrap.jo` — `_sa_*` table creation + admin seed from `.env`
5. Write `SchemaLoader.jo` — introspect target DB, exclude `_sa_*`, cache DDL
6. Define `SqlCap.jo` in `sandbox/caps/`
7. Write `SqlCapImpl.jo` — two-layer enforcement using `DbAdapter` + `SchemaLoader` cache
8. Write `Guest.jo` — thin `runTask(sql: SqlCap)` entry point
9. Write `Privilege.jo` — reads `_sa_table_privileges`, builds `SqlCapImpl` per session
10. Write `Auth.jo` + `Session.jo` — login, session cookie, per-session state
11. Write `AdminApi.jo` — `/admin/*` routes
12. Adapt `Server.jo` for all routes (login, `/api/turn`, `/admin/*`)
13. Generate `AGENT.md` dynamically in `Bootstrap.jo` from `SchemaLoader` output
14. Build split-pane HTML/JS frontend + admin panel
15. Write `skills/sql-api.md` and `skills/examples.md`
