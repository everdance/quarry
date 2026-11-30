# Development Milestones

Feature roadmap prioritized by impact and effort.

---

## Milestone 1 — Backend Foundations

### 1. Rate Limiting ✓
No limits on message frequency. A rogue query or LLM bug can exhaust the DB or LLM API budget.

- Per-user sliding-window limiter (20 req/min) in `src/RateLimiter.jo`; self-pruning, no background thread.
- `withRateLimit` wrapper applied to `/api/message`, `/api/query`, and `/api/upload` in `src/Server.jo`.
- Returns HTTP 429 with `Retry-After` header on breach.

### 2. User-Uploaded Tabular Data ✓
Users frequently need to cross-reference their own CSV/Excel data against the connected database.

- `POST /api/upload` accepts `multipart/form-data`; session ID via query param so the data dir is known before streaming.
- CSV and Excel parsed via `pandas` into a session-scoped `uploads.db` SQLite database (`src/UploadHandler.jo`).
- `__uploads__` datasource injected into every sandbox run; empty table list signals SqlGuard and `tableSchema` to skip the static whitelist and allow live discovery.
- Schema context updated on first turn (via `buildSchemaBlock`) and uploaded table names injected as a note on subsequent turns.
- Paperclip button in the composer with upload status banner (`assets/components/ChatPane.js`, `assets/store.js`).
- `sandbox/jo.toml` now contains only `api`/`runtime`/`guest`; test modules moved to `sandbox/tests/jo.toml` so `RunCodeTool`'s `.py.done` glob always resolves to `guest.py.done`.

### 3. Saved Queries ✓
Allow users to name and save generated SQL for one-click re-runs, bypassing the LLM for repeat analyses.

- `_sa_saved_queries` table in `admin.db` (per-user, with `ON DELETE CASCADE`).
- `src/SavedQueries.jo`: `GET /api/saved-queries`, `POST /api/saved-queries`, `DELETE /api/saved-query`.
- DataPane: save button (floppy icon) next to Edit for SELECT results; inline name input with auto-derived default; "Saved!" flash on success.
- Sidebar: "Saved queries" section; click runs query directly in data pane; inline delete confirmation.

### 4. Async Turn Execution ✓
Long-running queries block the HTTP worker thread and produce no feedback to the user.

- **Done**: `Session.startTurn` runs every turn on a background daemon thread; `POST /api/message` returns `{session}` immediately.
- **Done**: `GET /api/events?session=X&seen=N` — cursor-based poll endpoint; delivers events progressively at 2s intervals so users see tool calls and streaming text as they happen.
- **Done**: `Session.since(cursor)` — lock-free per-turn event buffer; safe for concurrent HTTP poll threads.
- **Done**: Frontend `pollTurn` replaces the streaming body reader; `loadHistory` reconnects automatically to in-progress turns on page reload/navigation.
- **Done**: UI — animated progress bar on the streaming bubble; pulsing-dot thinking indicator; active tool step label shown mid-stream.
- **Pending**: Enforce `queryTimeout` from `config.yml` in each DB adapter's `query()` and `exec()` via driver-native timeout parameters (`src/db/*Db.jo`).

### 5. Pagination & Large Result Performance ✓
Results were hard-capped at 100 rows for display; the full set is written to a CSV file.

- Replaced the flat 100-row cap with configurable `max_display_rows` (default: 200) in `config.yml`; `sandbox/runtime/Runtime.jo` reads `HARPE_MAX_DISPLAY_ROWS` from env.
- Added configurable `max_export_rows` (default: 0 = unlimited) for CSV export cap; `sandbox/runtime/Runtime.jo` reads `HARPE_MAX_EXPORT_ROWS` from env.
- `src/Config.jo` and `src/SessionHandlers.jo` wire the config values into the sandbox environment.
- `GET /api/file` serves the full CSV for browser download — no pagination needed.
- Row-by-row streaming deferred: `fetchall()` buffering is acceptable for single-user local use.

---

## Milestone 2 — UX

User personas:

| Persona | Background | Primary goal |
|---------|-----------|-------------|
| **Business user** | Exec, PM, ops — no SQL knowledge | Get an answer fast, trust it, share it |
| **Analyst** | Knows SQL, uses this to move faster | Tweak, validate, export results |
| **Admin / dev** | Manages the deployment | Control access, audit what ran |

### Daily Friction

**Auto-title sessions ✓** — On `turnFinish`, derive a 6-word title from the first user message (`titleFromText` in `src/Session.jo`). The session list now shows meaningful titles.

**Sortable result table ✓** — `sortCol`/`sortDir` state in data pane; `sortedRows` computed with numeric-first comparison; column headers clickable with ↑↓⇅ icons.

**Delete confirmation ✓** — Inline confirmation row expands below session/saved-query item on trash icon click; click again to dismiss; "Delete" / "Cancel" buttons.

**Timestamps + datasource label ✓** — `relativeTime()` helper renders "just now / Xm / Xh / Xd / Mon D" below each session title in the sidebar. `metaText` in DataPane now includes the datasource display name.

**Suggested starter questions** — The empty state is hardcoded and unhelpful on any non-demo deployment. Render 3–5 starter questions derived from the live schema at load time. One click inserts and sends.
- **Backend**: new `GET /api/starter-questions` endpoint in `src/SessionHandlers.jo`; calls the LLM with the schema block (same `buildSchemaBlock` output) and a tight prompt to generate 3–5 concrete questions. Returns `{ questions: [...] }`. Results are cached in memory per datasource fingerprint so repeated page loads don't re-call the LLM.
- **Frontend store** (`assets/store.js`): add `starterQuestions: []`; fetch on `checkAuth` after `loadTableList` resolves.
- **Frontend UI** (`assets/components/ChatPane.js`): in the empty-chat state, render question chips in place of the current placeholder text. Click calls `AppStore.insertTemplate(text, true)`. Hide once the first message is sent.

### Weekly Friction

**Multi-result navigation ✓** — When the agent runs multiple queries in one turn, only the last result shows. Collect all results into an ordered list; add a "Result 2 of 3 ◀ ▶" navigator to the data pane.
- **Frontend store** (`assets/store.js`): `normalizeRow` collects ALL step results into `msg.results = [...]`; `store.dataPane.resultIndex` tracks the active result within a message.
- **`selectMessage`**: initializes `dp.resultIndex` and calls `renderDataPaneResult`.
- **`DataPane.js`**: "Result N of M ◀ ▶" navigator shown when `activeMsg.results.length > 1`. No backend changes.

### Occasional Pain

**Queue input while agent is thinking ✓** — Textarea stays enabled during a turn with "Type to queue next message…" placeholder. Enter queues the text; a dismissable banner previews it. Auto-sent on `turnFinish`; cleared on interrupted/failed.

**Datasource hint near input ✓** — Datasource chips (name + green/red status dot) rendered on the right of the hint line below the composer, using existing `dsGroups` and `dsStatusCache`.

**Copy result as Markdown** — Add a "Copy as Markdown table" button to small results. Paste directly into Slack, Notion, email.
- `DataPane.js`: add `copyFlash` ref (mirrors `saveFlash`); `copyMarkdown()` builds a GFM table from `dp.columns` + `sortedRows` and calls `navigator.clipboard.writeText()`.
- Button appears next to "Download CSV" only when `dp.columns.length > 0 && dp.viewMode === 'table'`; flashes "Copied!" for 1.5s.
- No backend changes.


---

## Milestone 3 — Agent Intelligence

**Goal:** Be reliably correct on any schema you throw at it. This is the core differentiator for a local-first, open-source tool — users adopt based on trust in the answers, not the feature list.

### 1. Test Database Suite (internal quality gate)
Build a benchmark suite of realistic SQLite databases (e-commerce, HR, finance, etc.) with known ground-truth questions and expected results. Used internally to measure and prevent regressions in answer quality before shipping any intelligence change. No user-facing surface.

### 2. Table Metadata in Schema Context ✓
Inject row counts and column metadata into the schema block the LLM receives. Helps the agent reason correctly about data shape (e.g., notice a table is empty, understand column types and nullability).

- `TableStats(rowCount)` collected per table during `refreshSchema`; cached alongside column metadata in `SchemaCache`.
- `quoteIdentifier()` added to `DbAdapter` interface so each driver quotes table names correctly (double-quote for SQLite/Postgres/Redshift/Snowflake/ClickHouse, backtick for MySQL/Databricks/BigQuery).
- `buildSchemaBlock` now emits full column metadata + row counts per table.
- Two guards prevent context blowout on large schemas: TABLE_CAP (50 tables) truncates with a hint; COL_CAP (500 total columns) falls back to names-only listing.

### 3. LLM Data Feeding Strategy ✓
Explicit, configurable policy for how query results are fed back to the LLM:

- Small results (≤ `max_display_rows`, default 200): full rows passed as-is.
- Truncated results: `llm_sample_rows` (default 50) sample rows + per-column stats computed over first 10k rows via pandas. Stats include numeric (min/max/mean) or categorical (distinct count + top 3 values) per column.
- `llm_sample_rows` configurable in `config.yml`; stats computation is best-effort (failure skipped silently).
- numpy scalar types converted to native Python before JSON serialization.

### 4. Schema Scoping for Large Sources ✓ (partial)
When a datasource has hundreds of tables, the full schema context blows the token budget and degrades answer quality.

- TABLE_CAP (50) hard limit per datasource with a hint to the LLM about dropped tables.
- Heuristic pre-filter strips temp/staging/backup/archive/date-stamped/versioned tables by name pattern before applying the cap; falls back to full list if filter is too aggressive (< 5 tables left).
- Dynamic per-query relevance ranking and frontend table browser/pin deferred — static heuristic is sufficient for the individual-user use case.

### 7. Drag & Drop Data Ingestion ✓
Lower the friction for the most common individual-user workflow: "I have a file, I want to ask questions about it."

- Excel (`.xlsx`/`.xls`) confirmed supported end-to-end — backend calls `pandas.read_excel()` via `openpyxl`; frontend file input already accepted these extensions.
- Drag a CSV or Excel file anywhere onto the chat area to upload. Full-screen drop overlay ("Drop CSV or Excel file to upload") appears on drag-enter; drop calls the same `AppStore.uploadFile` path as the paperclip. Drag counter handles nested element enter/leave correctly.
- Clipboard paste: `@paste` on the textarea intercepts `Ctrl+V` when the clipboard carries a file (not text) and triggers the same upload flow; plain-text paste is unaffected.

---

## Milestone 4 — Data Ingestion & Source Management

### 1. Dynamic Datasource Add / Remove ✓
Add and remove datasources at runtime via the admin API without restarting the server.

- `_sa_datasources` table in `admin.db` with soft-delete (`deleted_at`) and normalized fields (`username`, `database_name`, `schema_name`, `extra` JSON for Snowflake warehouse / Databricks http_path).
- `src/DatasourceRepo.jo`: `loadAll`, `save`, `remove` — maps between DB column names and in-memory `DataSource` fields.
- `src/Bootstrap.jo`: creates `_sa_datasources` on first run; `migrateDatasources` seeds from `config.yml` datasources section (if present) on first startup only — idempotent, skips if table already has rows.
- `src/db/DbAdapter.jo`: `DbPool.datasources` is now a mutable list; `setDatasources(list)` and `evictSchema(id)` allow live updates after admin CRUD.
- `src/AdminApi.jo`: `GET /admin/datasources`, `POST /admin/datasources`, `POST /admin/datasources/delete` — persist to DB, reload in-memory list, trigger schema refresh.
- `config.yml` datasources section removed; replaced by a comment with migration instructions. Add the section back temporarily to seed a fresh deployment.

### 2. Admin DB as PostgreSQL (optional)
Allow `admin.db` (sessions, saved queries, audit log) to be backed by Postgres instead of SQLite. Low priority — SQLite is fine for individual use; this matters only if someone deploys for a small team.

---

## Summary

| # | Feature | Impact | Effort | Status |
|---|---------|--------|--------|--------|
| 1 | Rate limiting | High | Low | ✓ |
| 2 | User-uploaded tabular data | High | Medium | ✓ |
| 3 | Saved queries | Medium | Medium | ✓ |
| 4 | Async turn execution | High | Medium | ✓ |
| 4b | Query timeout enforcement | High | Low | ✓ |
| 5 | Pagination & large result perf | High | Medium | ✓ |
| UX | Auto-title sessions | Medium | Low | ✓ |
| UX | Sortable result table | Medium | Low | ✓ |
| UX | Delete confirmation | Low | Low | ✓ |
| UX | Timestamps + datasource label | Low | Low | ✓ |
| UX | Queue input while busy | Medium | Low | ✓ |
| UX | Datasource hint near input | Low | Low | ✓ |
| UX | Copy result as Markdown | Medium | Low | ✓ |
| UX | Suggested starter questions | Medium | Medium | ✓ |
| UX | Multi-result navigation | Medium | Medium | ✓ |
| M3.1 | Test database suite | High | Medium | pending |
| M3.2 | Table metadata in schema context | High | Medium | ✓ |
| M3.3 | LLM data feeding strategy | High | Low | ✓ |
| M3.4 | Schema scoping for large sources | High | High | ✓ partial |
| M3.6 | Drag & drop + Excel upload | Medium | Low | ✓ |
| M4.1 | Dynamic datasource add/remove | Medium | Medium | ✓ |
| M4.2 | Admin DB as PostgreSQL | Low | Medium | pending |

---

## Out of Scope (for individual open-source use case)

The following ideas were considered but deprioritized — they target team/enterprise workflows rather than individual data users:

- **Workspace / task / job / automation** — meaningful only with multiple users or scheduled pipelines
- **User-scoped datasources** — single-user deployment has no access control requirement
- **External connectors (Slack, email)** — adds infrastructure complexity with no solo-user benefit
- **Data migration tooling** — different tool category; out of focus
- **History summarization** — worth revisiting if context limits become a practical problem; defer until then