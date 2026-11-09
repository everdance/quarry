# Development Milestones

Feature roadmap prioritized by impact and effort.

---

## Milestone 1 — Backend Foundations

### 1. Schema Caching & Prefetching
`GET /api/tables` opens a fresh DB connection and runs `tables()` + `tableColumns()` on every request. On large warehouses (Snowflake, BigQuery, Databricks) this adds 2–5s of latency every time the sidebar loads or the LLM builds its schema context.

- Cache schema per datasource in memory with a configurable TTL (default: 5 min).
- Prefetch schema on server start and after any connection pool acquisition succeeds.
- Invalidate cache on explicit `POST /api/refresh-schema` or when `tables()` returns a changed set.
- File: `src/Server.jo` + new `src/SchemaCache.jo`

### 2. Long Query Optimization & Async Execution
Long-running queries block the SSE stream, hold the HTTP worker thread, and produce no feedback to the user. Queries that exceed ~5s should run asynchronously.

- Run the LLM-generated SQL in a background thread; stream incremental status events (`query_started`, `query_progress`, `query_done`) over SSE.
- Enforce a per-datasource `query_timeout` from `config.yml` at the driver level (already plumbed into `DataSource.queryTimeout` but not yet applied in adapters).
- Apply `queryTimeout` in each adapter's `query()` and `exec()` via driver-native timeout parameters.
- Files: `src/Session.jo`, `src/db/*Db.jo`, `src/Config.jo`

### 3. User-Uploaded Tabular Data
Users frequently need to cross-reference their own CSV/Excel data against the connected database. There is no upload path today.

- Accept `multipart/form-data` file upload on a new `POST /api/upload` endpoint.
- Parse CSV and Excel (via `pandas`) into a temporary SQLite table scoped to the session.
- Register the temp table in the schema context so the LLM can JOIN against it.
- Auto-drop temp tables on session close.
- Files: `src/Server.jo` + new `src/UploadHandler.jo`

### 4. Pagination & Large Result Performance
Results are hard-capped at 100 rows for display; the full set is written to a CSV file. Browsing >100-row results requires downloading a file. There is no server-side pagination on the query or export endpoint.

- Add `limit`/`offset` parameters to the `POST /api/run` and `GET /api/file` endpoints.
- Stream large result sets row-by-row from the driver instead of buffering the full `fetchall()` in memory.
- Replace the flat 100-row cap with a configurable `max_display_rows` (default: 200) and a separate `max_export_rows` (default: unlimited).
- Files: `src/Server.jo`, `src/db/DbAdapter.jo`, each `src/db/*Db.jo`

### 5. Rate Limiting
No limits on message frequency. A rogue query or LLM bug can exhaust the DB or LLM API budget.

- Add a per-user message rate limit (e.g. 20/min) in `src/Server.jo`.
- Return HTTP 429 with a `Retry-After` header on breach.
- File: `src/Server.jo`

---

## Milestone 2 — Auth & Access Control

### 6. Role Hierarchy Enforcement
Roles (`admin`, `editor`, `viewer`) are defined but only `admin` is enforced. `viewer` should block all mutate operations; `editor` should be the only non-admin role that can write.

- Files: `src/Auth.jo`, `src/Server.jo`

### 7. Token Expiry / Session TTL
Tokens are revoked on logout but never expire automatically.

- Add `created_at` to the token registry and enforce a configurable TTL (default: 8h).
- File: `src/Auth.jo`

### 8. Saved Queries
Allow users to name and save generated SQL for one-click re-runs, bypassing the LLM for repeat analyses.

- Requires: new table in `admin.db`, new endpoints in `src/Server.jo`, UI in sidebar.

---

## Milestone 3 — UX

User personas:

| Persona | Background | Primary goal |
|---------|-----------|-------------|
| **Business user** | Exec, PM, ops — no SQL knowledge | Get an answer fast, trust it, share it |
| **Analyst** | Knows SQL, uses this to move faster | Tweak, validate, export results |
| **Admin / dev** | Manages the deployment | Control access, audit what ran |

### Daily Friction

**Auto-title sessions** — The session list shows "New chat" for every entry. After a few days, users cannot find yesterday's analysis. On `turnFinish`, derive a 5–7 word title from the first user message and write it back to the session record. *(Low effort, backend write on turnFinish)*

**Suggested starter questions** — The empty state is hardcoded and unhelpful on any non-demo deployment. Render 3–5 starter questions derived from the live schema at load time. One click inserts and sends. *(Medium effort, schema → LLM suggestions)*

**Follow-up suggestions** — After each response, surface 2–3 relevant follow-up questions as clickable chips below the agent response. Include a `suggestions` array in the `turnFinish` event payload. *(Medium effort)*

**Sortable result table** — Track `sortCol`/`sortDir` state; sort rows client-side on column header click. *(No backend, Low effort)*

### Weekly Friction

**Multi-result navigation** — When the agent runs multiple queries in one turn, only the last result shows. Collect all `exportResult` events into an ordered list; add a "Result 2 of 3 ◀ ▶" navigator to the data pane. *(Medium effort)*

**Timestamps + datasource label** — Add `created_at` to session records and render relative timestamps in the sidebar. Add `datasource_name` to `exportResult` events and display it in the data pane header. *(Low effort)*

**Delete confirmation** — `deleteSession()` fires immediately on trash icon click with no recovery. Show a brief inline confirmation or a 5-second undo toast. *(No backend, Low effort)*

**localStorage token (requires token expiry)** — `sessionStorage` forces re-login on every new tab. Move to `localStorage` only after token TTL (Milestone 2 #8) is implemented. *(Low effort)*

### Occasional Pain

**Queue input while agent is thinking** — Allow typing during a turn; disable only the send button. Auto-submit the queued message on `turnFinish`. *(No backend, Low effort)*

**Datasource hint near input** — Show a "Querying: [Name]" label near the composer on multi-datasource deployments. *(No backend, Low effort)*

**Copy result as Markdown** — Add a "Copy as Markdown table" button to small results. Paste directly into Slack, Notion, email. *(No backend, Low effort)*

**Chart titles + scatter plot** — Derive a chart title from the last user message; expose a title input in the chart options panel. Add scatter as a fourth chart type. *(No backend, Low effort)*

---

## Summary

| # | Feature | Impact | Effort | Milestone |
|---|---------|--------|--------|-----------|
| 1 | Schema caching & prefetching | High | Medium | 1 |
| 2 | Long query async + timeouts | High | Medium | 1 |
| 3 | User-uploaded tabular data | High | Medium | 1 |
| 4 | Pagination & large result perf | High | Medium | 1 |
| 5 | Rate limiting | High | Low | 1 |
| 6 | Role hierarchy enforcement | Medium | Low | 2 |
| 7 | Token expiry | Medium | Low | 2 |
| 8 | Saved queries | Medium | Medium | 2 |
| UX | See Milestone 3 | Medium–High | Low–Medium | 3 |
