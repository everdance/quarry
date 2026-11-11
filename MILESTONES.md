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

### 4. Long Query Optimization & Async Execution
Long-running queries block the SSE stream, hold the HTTP worker thread, and produce no feedback to the user. Queries that exceed ~5s should run asynchronously.

- Run the LLM-generated SQL in a background thread; stream incremental status events (`query_started`, `query_progress`, `query_done`) over SSE.
- Enforce a per-datasource `query_timeout` from `config.yml` at the driver level (already plumbed into `DataSource.queryTimeout` but not yet applied in adapters).
- Apply `queryTimeout` in each adapter's `query()` and `exec()` via driver-native timeout parameters.
- Files: `src/Session.jo`, `src/db/*Db.jo`, `src/Config.jo`

### 5. Pagination & Large Result Performance
Results are hard-capped at 100 rows for display; the full set is written to a CSV file. Browsing >100-row results requires downloading a file. There is no server-side pagination on the query or export endpoint.

- Add `limit`/`offset` parameters to the `POST /api/run` and `GET /api/file` endpoints.
- Stream large result sets row-by-row from the driver instead of buffering the full `fetchall()` in memory.
- Replace the flat 100-row cap with a configurable `max_display_rows` (default: 200) and a separate `max_export_rows` (default: unlimited).
- Files: `src/Server.jo`, `src/db/DbAdapter.jo`, each `src/db/*Db.jo`

---

## Milestone 2 — UX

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

### Occasional Pain

**Queue input while agent is thinking** — Allow typing during a turn; disable only the send button. Auto-submit the queued message on `turnFinish`. *(No backend, Low effort)*

**Datasource hint near input** — Show a "Querying: [Name]" label near the composer on multi-datasource deployments. *(No backend, Low effort)*

**Copy result as Markdown** — Add a "Copy as Markdown table" button to small results. Paste directly into Slack, Notion, email. *(No backend, Low effort)*

**Chart titles + scatter plot** — Derive a chart title from the last user message; expose a title input in the chart options panel. Add scatter as a fourth chart type. *(No backend, Low effort)*

---

## Summary

| # | Feature | Impact | Effort |
|---|---------|--------|--------|
| 1 | Rate limiting | High | Low | ✓ |
| 2 | User-uploaded tabular data | High | Medium | ✓ |
| 3 | Saved queries | Medium | Medium | ✓ |
| 4 | Long query async + timeouts | High | Medium |
| 5 | Pagination & large result perf | High | Medium |
| UX | See Milestone 2 | Medium–High | Low–Medium |
