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

### 4. Async Turn Execution ✓ (timeout enforcement pending)
Long-running queries block the HTTP worker thread and produce no feedback to the user.

- **Done**: `Session.startTurn` runs every turn on a background daemon thread; `POST /api/message` returns `{session}` immediately.
- **Done**: `GET /api/events?session=X&seen=N` — cursor-based poll endpoint; delivers events progressively at 2s intervals so users see tool calls and streaming text as they happen.
- **Done**: `Session.since(cursor)` — lock-free per-turn event buffer; safe for concurrent HTTP poll threads.
- **Done**: Frontend `pollTurn` replaces the streaming body reader; `loadHistory` reconnects automatically to in-progress turns on page reload/navigation.
- **Done**: UI — animated progress bar on the streaming bubble; pulsing-dot thinking indicator; active tool step label shown mid-stream.
- **Pending**: Enforce `queryTimeout` from `config.yml` in each DB adapter's `query()` and `exec()` via driver-native timeout parameters (`src/db/*Db.jo`).

### 5. Pagination & Large Result Performance ✓ (partial)
Results were hard-capped at 100 rows for display; the full set is written to a CSV file.

- **Done**: Replaced the flat 100-row cap with configurable `max_display_rows` (default: 200) in `config.yml`; `sandbox/runtime/Runtime.jo` reads `HARPE_MAX_DISPLAY_ROWS` from env.
- **Done**: Added configurable `max_export_rows` (default: 0 = unlimited) for CSV export cap; `sandbox/runtime/Runtime.jo` reads `HARPE_MAX_EXPORT_ROWS` from env.
- **Done**: `src/Config.jo` and `src/SessionHandlers.jo` wire the config values into the sandbox environment.
- **Pending**: Add `limit`/`offset` parameters to `GET /api/file` for server-side pagination of the CSV download.
- **Pending**: Stream large result sets row-by-row from the driver instead of buffering the full `fetchall()` in memory.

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

**Suggested starter questions** — The empty state is hardcoded and unhelpful on any non-demo deployment. Render 3–5 starter questions derived from the live schema at load time. One click inserts and sends. *(Medium effort, schema → LLM suggestions)*

**Follow-up suggestions** — After each response, surface 2–3 relevant follow-up questions as clickable chips below the agent response. Include a `suggestions` array in the `turnFinish` event payload. *(Medium effort)*

### Weekly Friction

**Multi-result navigation** — When the agent runs multiple queries in one turn, only the last result shows. Collect all `exportResult` events into an ordered list; add a "Result 2 of 3 ◀ ▶" navigator to the data pane. *(Medium effort)*

### Occasional Pain

**Queue input while agent is thinking ✓** — Textarea stays enabled during a turn with "Type to queue next message…" placeholder. Enter queues the text; a dismissable banner previews it. Auto-sent on `turnFinish`; cleared on interrupted/failed.

**Datasource hint near input ✓** — Datasource chips (name + green/red status dot) rendered on the right of the hint line below the composer, using existing `dsGroups` and `dsStatusCache`.

**Copy result as Markdown** — Add a "Copy as Markdown table" button to small results. Paste directly into Slack, Notion, email. *(No backend, Low effort)*

**Chart titles + scatter plot** — Derive a chart title from the last user message; expose a title input in the chart options panel. Add scatter as a fourth chart type. *(No backend, Low effort)*

---

## Summary

| # | Feature | Impact | Effort | Status |
|---|---------|--------|--------|--------|
| 1 | Rate limiting | High | Low | ✓ |
| 2 | User-uploaded tabular data | High | Medium | ✓ |
| 3 | Saved queries | Medium | Medium | ✓ |
| 4 | Async turn execution | High | Medium | ✓ partial |
| 4b | Query timeout enforcement | High | Low | ✓ |
| 5 | Pagination & large result perf | High | Medium | ✓ partial |
| UX | Auto-title sessions | Medium | Low | ✓ |
| UX | Sortable result table | Medium | Low | ✓ |
| UX | Delete confirmation | Low | Low | ✓ |
| UX | Timestamps + datasource label | Low | Low | ✓ |
| UX | Queue input while busy | Medium | Low | ✓ |
| UX | Datasource hint near input | Low | Low | ✓ |
| UX | Copy result as Markdown | Medium | Low | pending |
| UX | Chart titles + scatter plot | Medium | Low | pending |
| UX | Follow-up suggestions | High | Medium | pending |
| UX | Suggested starter questions | Medium | Medium | pending |
| UX | Multi-result navigation | Medium | Medium | pending |
