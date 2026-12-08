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
- **Done (4b)**: Query timeout is a per-source setting (`query_timeout`, Data Sources panel), applied natively by each adapter (`src/db/*Db.jo`: Postgres/Redshift `statement_timeout`, MySQL `max_execution_time`, Snowflake `STATEMENT_TIMEOUT_IN_SECONDS`, BigQuery job timeout, ClickHouse `max_execution_time`) and by the sandbox drivers. Databricks relies on the warehouse's own statement timeout; SQLite has none.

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

**Suggested starter questions (removed)** — Shown as chips in the empty state, generated from table and column names (not by the LLM, as first planned). Removed once the table finder (M5.7) took over the panel: they were generic ("Show me the first 10 rows from …") and pushed the finder down. `/api/starter-questions` is gone.

### Weekly Friction

**Multi-result navigation ✓** — When the agent runs multiple queries in one turn, only the last result shows. Collect all results into an ordered list; add a "Result 2 of 3 ◀ ▶" navigator to the data pane.
- **Frontend store** (`assets/store.js`): `normalizeRow` collects ALL step results into `msg.results = [...]`; `store.dataPane.resultIndex` tracks the active result within a message.
- **`selectMessage`**: initializes `dp.resultIndex` and calls `renderDataPaneResult`.
- **`DataPane.js`**: "Result N of M ◀ ▶" navigator shown when `activeMsg.results.length > 1`. No backend changes.

### Occasional Pain

**Queue input while agent is thinking ✓** — Textarea stays enabled during a turn with "Type to queue next message…" placeholder. Enter queues the text; a dismissable banner previews it. Auto-sent on `turnFinish`; cleared on interrupted/failed.

**Datasource hint near input (removed)** — Datasource chips (name + green/red status dot) on the right of the hint line below the composer. Removed: the help panel's table finder lists the sources and hides disconnected ones, and a failing source still shows its "Cannot connect" line there.

**Copy result as Markdown ✓** — Add a "Copy as Markdown table" button to small results. Paste directly into Slack, Notion, email.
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

### 5. Drag & Drop Data Ingestion ✓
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

### 3. Live Testing of Other Data Sources
PostgreSQL, SQLite and BigQuery are already covered; Postgres and MySQL also run in CI against service containers (M6.5). The warehouse suites skip unless their env vars are set. Databricks, Snowflake and ClickHouse have been used end-to-end in the app against real accounts (schema load, table finder, queries), but their integration suites haven't been run. Redshift was removed instead (M5.10).

| Kind | Integration test env vars | Live setup needed | Status |
|---|---|---|---|
| Databricks | `_DA_TEST_DB_HOST`, `_HTTP_PATH`, `_TOKEN`, `_SCHEMA` | SQL warehouse + personal access token | used in the app; suite pending |
| Snowflake | `_DA_TEST_SF_ACCOUNT`, `_USER`, `_PASSWORD`, `_DATABASE`, `_SCHEMA`, `_WAREHOUSE` | Trial account + warehouse; a PAT as the password | used in the app; suite pending |
| ClickHouse | `_DA_TEST_CH_HOST`, `_PORT`, `_USER`, `_PASSWORD`, `_DATABASE` | ClickHouse Cloud trial (port 8443) or local container | used in the app; suite pending |
| MySQL | `_DA_TEST_MY_HOST`, `_PORT`, `_USER`, `_PASSWORD`, `_DATABASE` | Local container | ✓ in CI |

**Test layers (step A ✓).**
- `AdapterContractTest`: the same four checks for every server adapter, from a per-kind fixture. Typed values (date, timestamp, decimal, array) through `jsonCell`, the Data pane's conversion. A second namespace listed and loaded. Bare names reading the default namespace, the one `defaultNamespace` gives the guard (same table name, 1 row there, 2 in the second namespace). Cleanup. SQLite always runs; Postgres, MySQL and ClickHouse run in CI; Snowflake (built the M5.9 way) and Databricks when their variables are set. BigQuery is left out: its free sandbox has no DML.
- Every live suite (`DbAdapterTest`, `SqlCapImplTest`) ends with a cleanup test that drops its `_da_test_<run>*` tables (jtest has no after-suite hook).
- CI runs a ClickHouse container next to Postgres and MySQL and fails if any of the three is skipped.
**Stand-ins and driver checks (step B ✓).**
- `DriverContractTest` (sandbox): every driver, through the SqlCap a guest gets: an allowed table read and another refused; date, timestamp, decimal and array as text the agent can read; a bare name reading the default namespace; writes only with write access; cleanup. ClickHouse uses the CI container; Snowflake and Databricks use stand-ins, or real accounts when their variables are set.
- **Snowflake: fakesnow** (`requirements-dev.txt`), which patches `snowflake.connector` and runs Snowflake SQL on DuckDB in process. The server adapter's contract runs on it too, including `SHOW SCHEMAS IN ACCOUNT`. It doesn't list views in `information_schema.tables` and has no `ALTER SESSION` (the query timeout).
- **Databricks: a fake connector** (`sandbox/tests/integration/fakes/databricks_fake.py`): SQL on DuckDB, rows built by the real connector's own `_convert_arrow_table`, so cells have its types. It checks the driver (connection arguments, results, the guard), not Databricks SQL.
- **Found on the way:** Databricks returns ARRAY columns as numpy arrays and STRUCT columns as dicts, which both conversions turned into Python reprs (`['a' 'b']`). Arrays, lists and structs are now JSON text (`["a", "b"]`) in `jsonCell` and `toSqlValue`, and numpy scalars plain numbers. Snowflake's schema listing now skips `information_schema` in any case.
- **Not planned:** a manually triggered workflow running the warehouse suites from repository secrets (trial accounts don't last). To check a real account, export its `_DA_TEST_*` variables and run the suites locally: the same checks then use it instead of the stand-in.

For each kind:
- Run `jo exec test-integration` with its env vars set; the suite must report passes, not "skipped".
- Add, edit and delete it in the Data Sources panel; tables appear without a restart.
- Schema loads: table list, column types, row counts (quoting via `quoteIdentifier`).
- A plain-English question returns correct rows and a chart.
- A multi-step question joins this source with an uploaded CSV.
- A write (UPDATE/INSERT) is allowed for editors and blocked for viewers.
- `query_timeout` stops a long query.
- Large result: display cap, CSV download, sample rows sent to the LLM.
- Blocking the source for a user hides it from that user.

Record findings (driver quirks, required permissions) for the M6.4 "Data sources" doc page.

Findings so far:
- ✓ **Saving Databricks/Snowflake crashed** (`TypeError: Object of type jo_Map1 is not JSON serializable`): `DatasourceRepo.buildExtra` passed a Jo `Map` to `json.dumps`. Fixed (Python dict); regression test `tests/integration/DatasourceRepoTest.jo`.
- ✓ **Heartbeat kept cloud warehouses awake.** It opened a new connection and ran `SELECT 1` every 10 s on every source (pool_size defaults to 0), so Databricks/Snowflake warehouses never auto-suspended and Databricks saw ~8,600 new sessions/day. Fixed: warehouse kinds (Databricks, Snowflake, BigQuery) are checked once when added or edited, then only by real queries or the new **Test** button in the Data Sources panel; other kinds back off after failures (10 s → 5 min). Tests: `tests/unit/DsHeartbeatTest.jo`.
- Databricks `BAD_REQUEST: Cannot create the resource, please try again later` on connect: auth succeeded; the SQL warehouse could not start a session (stopped warehouse, workspace capacity/quota, or session throttling). Re-test after the heartbeat fix.
- ✓ **Databricks schema load crashed** (`jo_py_len` on a Jo `List` in `DatabricksAdapter.tables()`), and `split("\\.")` is a literal split, so `catalog.schema` was never split. Fixed: `splitCatalogSchema` helper; the connection now sets `catalog`/`schema` on the session so `information_schema` and unqualified names resolve in the configured catalog. Tests: `tests/unit/DsHeartbeatTest.jo`.
- ✓ **Databricks schema queries failed with `PARSE_SYNTAX_ERROR … near '%'`**: the adapter rewrote `?` to `%s`, but databricks-sql-connector ≥ 3.0 (4.8 installed) uses native `?` parameters and rejects `%s`. Fixed: SQL is passed through unchanged.
- ✓ **Databricks listed no tables**: `tables()` filtered on `table_type = 'BASE TABLE'`, which Databricks never reports (it uses MANAGED / EXTERNAL / VIEW / …). Fixed: no type filter, so views and shared tables are included.
- [ ] **Databricks: browse all catalogs.** A source covers one `catalog.schema`, so each schema (e.g. `samples.tpch`, `samples.nyctaxi`) needs its own source. Addressed by Milestone 5.
- Databricks: `query_timeout` is not applied by the adapter (set statement timeout on the warehouse instead).

---

## Milestone 5 — Catalog-Scale Data Sources

**Goal:** one data source per *connection*, not per schema. A Databricks workspace, Snowflake account or BigQuery project is browsed as a whole (catalogs › schemas › tables), and small SQL databases keep working exactly as they do today.

### Why the current model breaks on warehouses

| Where | Today | Problem at warehouse scale |
|---|---|---|
| `DataSource.schema` | One schema per source | One source per schema; shared catalogs are invisible |
| `DbPool.refreshSchema` | `tables()`, then per table a column query **and `SELECT COUNT(*)`** | Thousands of round trips; full scans of huge tables (e.g. `samples.tpch_sf1000.lineitem`, ~6 B rows) burn warehouse time |
| `SchemaCache` | In memory, rebuilt on every start | Re-scans the whole warehouse after each restart |
| `buildSchemaBlock` | Whole schema in the system prompt, capped at 50 tables | Can't scale to thousands of tables; the cap silently hides the rest |
| `SqlGuard` / allowlists | Single-part table names | `catalog.schema.table` can't be named or checked |

### Compatibility principle: one name model, per-kind depth

Every table is addressed by a `TableRef(catalog, schema, name)`. Each kind uses only the levels it actually has; the unused levels are fixed by the connection and never shown.

| Kind | Native naming | `catalog` | `schema` | Browsable levels | Default scope (today's behavior) |
|---|---|---|---|---|---|
| SQLite | `table` | — | — | table | all tables |
| MySQL | `db.table` | — | database | schema, table | `database` field |
| ClickHouse | `db.table` | — | database | schema, table | `database` field |
| PostgreSQL | `db.schema.table` | fixed by connection | schema | schema, table | `schema` field, else all non-system schemas |
| Snowflake | `db.schema.table` | database | schema | catalog, schema, table | `database.schema` fields |
| BigQuery | `project.dataset.table` | project | dataset | catalog, schema, table | `dataset` field |
| Databricks | `catalog.schema.table` | catalog | schema | catalog, schema, table | `catalog.schema` field |

How this keeps traditional databases unchanged:
- **Existing settings migrate to a scope.** The current `database` / `schema` fields become the source's initial scope pattern (e.g. Postgres `public` → scope `public`; Databricks `samples.tpch` → `samples.tpch`). Nothing has to be re-entered.
- **Shortest unambiguous names.** The prompt, sidebar and guard use the shortest name that is unique within the scope. A single-schema Postgres source still shows and accepts `orders`; `sales.orders` appears only when two schemas share a table name.
- **Unqualified names still resolve.** The guard resolves a bare name against the session default (Postgres `search_path`, MySQL current database, Databricks/Snowflake session catalog and schema), so LLM-written SQL that works today keeps working.
- **Small sources keep the full prompt.** Below a threshold (≈ 50 tables / 500 columns), the full schema still goes into the system prompt as today; discovery tools only take over above it.
- **Per-kind SQL dialect.** Name parsing and quoting use sqlglot with the kind's dialect (backticks for MySQL/Databricks/BigQuery, double quotes for Postgres/Snowflake/Redshift).

### 1. Stop row counts on warehouses ✓
- `DbPool.refreshSchema` skips `SELECT COUNT(*)` for warehouse kinds (Databricks, Snowflake, BigQuery); those tables have no row count in the prompt. `isWarehouseKind` moved to `src/db/DbAdapter.jo`, shared with the heartbeat.
- Other kinds still count; catalog estimates replace that in §2.

### 2. Metadata store with bulk loading ✓ (single namespace)
- `DbAdapter.loadMetadata(): MetaSnapshot` replaces `tables()` + per-table `tableColumns(name)` in every adapter: one query for tables/views, one for all columns (SQLite uses `pragma_table_info`). `TableInfo(name, isView, rowCount, exact, comment)`.
- Views are included everywhere (Postgres, MySQL, Redshift, Snowflake and BigQuery used to filter on `BASE TABLE`) and shown as `[view]` in the prompt.
- Row counts from catalog estimates: Postgres `pg_class.reltuples`; Redshift `svv_table_info.tbl_rows`; MySQL `table_rows`; ClickHouse `system.tables.total_rows`; Snowflake `row_count`; BigQuery `__TABLES__`; Databricks none. SQLite counts exactly. A table with no estimate is counted exactly on non-warehouse kinds. Estimates show as `~N rows` in the prompt; table comments are included.
- Persisted in `admin.db` (`_sa_meta_sources`, `_sa_meta_tables`, `_sa_meta_columns`, `src/db/MetadataStore.jo`). Startup loads stored metadata first; warehouses with stored metadata are not re-scanned (the admin **Test** button reloads them); other kinds are re-scanned live and keep the stored copy if that fails. Saving or deleting a source drops its stored metadata.
- Tests: `tests/integration/MetadataStoreTest.jo`, SQLite metadata details in `DbAdapterTest.jo`, `tests/unit/SchemaMetaTest.jo`. Postgres/MySQL view tests run with M4.3's live env vars.
- Moved to §4 (they need scopes to exist): `listNamespaces()`, per-namespace lazy loading and per-schema refresh.
- Fixed on the way: SQLite listed `sqlite_sequence` and its `_sa_%` filter treated `_` as a wildcard.

### 3. Qualified names end to end ✓
- Each source has a default namespace, `defaultNamespace(ds)` in `src/db/DbAdapter.jo` (the table above), and a sqlglot dialect, `sqlDialect(kind)`.
- The sandbox receives allowed tables as `[catalog, schema, name]` triples plus the dialect and default namespace. `SqlGuard.checkIn` parses in the dialect (backtick SQL used to be a parse error), resolves every reference and compares all three levels. Before, it compared only the last part, so `other_catalog.x.customer` passed whenever `customer` was allowed.
- CTE names are no longer mistaken for tables (`WITH x AS (…) SELECT … FROM x` used to be blocked).
- `allowedTables()` returns the shortest names; `tableSchema()` accepts bare or qualified names.
- Direct queries (`DB.validateQuery`) now enforce the same rules. Before, they accepted any table the connection could reach, and parsed without a dialect.
- The prompt heading names the location: `Datasource: My DBR  id: dbr  (databricks; tables in samples.tpch)`.
- Audit `tables_used` records qualified names: the sandbox reports what its guard resolved; direct queries resolve server-side.
- Moved to §4: per-part `quoteIdentifier`. Until a source spans several namespaces, all metadata sits in the connection's default namespace, so bare quoting is enough.
- Tests: `sandbox/tests/unit/SqlGuardTest.jo` (qualified names, dialects, CTEs), `tests/unit/TableNamesTest.jo`, `tests/integration/AuditLogTest.jo`.

### 4. Scope instead of a schema field ✓
- The schema field is replaced by **Scope**, a list of patterns: `samples.tpch, samples.*`. The first entry, if it has no wildcard, is the *default namespace*: where bare names resolve and the connection's session schema. It is derived into `DataSource.schema` on save (`scopeDefault`), so adapters and drivers connect as before. Existing sources migrate on load: a stored schema with no scope becomes the scope (`scopeOf`). MySQL/ClickHouse keep their Database field (needed to connect) as the default; their scope lists other databases.
- **Changed from the plan:** an empty scope means the kind's own default (Postgres `public`, otherwise nothing), not "everything visible". Without lazy loading, "everything" would eagerly load a whole workspace. A wildcard-only scope has no default (Postgres still defaults to `public`), so its tables are named qualified.
- Exact entries are taken as written; the database's namespace list is only queried when a pattern has a wildcard, so a one-schema scope costs no extra query.
- Pattern rules (`scopePatterns`, `inScope`, `namespacesToLoad` in `src/db/DbAdapter.jo`): comma- or newline-separated, `*`/`?` wildcards, case-insensitive. A pattern is written like a name: `catalog.schema`, or a schema alone in the default catalog. System namespaces (`information_schema`, `pg_*`, `mysql`, `sys`, Databricks `system`, …) match only a pattern without wildcards. At most 100 namespaces per source.
- Stored in the `extra` JSON column beside `warehouse`/`http_path` (no table change); the admin form has a Scope input for every kind but SQLite.
- Adapters: `listNamespaces()` (Postgres/Redshift `pg_namespace`; MySQL `information_schema.schemata`; ClickHouse `system.databases`; Snowflake schemata of the connection's database; BigQuery datasets of the project; Databricks `system.information_schema.schemata`, all catalogs) and `loadMetadata(catalog, schema)`. Listing is skipped when the scope is empty.
- `DbPool.refreshSchema` loads the default namespace plus every listed namespace the scope matches. A failing extra namespace is skipped with a warning; a failing default fails the refresh.
- Tables are stored per namespace (`_sa_meta_tables`/`_sa_meta_columns` gain `catalog`, `schema`; the M5.2 layout is dropped and rebuilt on startup, since it only caches). The schema cache keys tables by shortest name (`customer`, `nyctaxi.trips`) and keeps each key's full reference (`DsSchema.refs`). Default-namespace tables sort first, so prompt caps cut extra namespaces first.
- The sandbox receives each table's full reference. `tableSchema()` and the drivers' `fetchSchema(ref)` look a table up in its own namespace. Direct queries check against the same references. Exact row counts quote `schema.table`.
- Tests: `tests/unit/TableNamesTest.jo` (scope matching, shortest names), `tests/integration/MetadataStoreTest.jo` (per-namespace storage, layout rebuild, qualified keys), `DatasourceRepoTest.jo` (scope round-trip).
- **Deferred to §6:** lazy per-namespace loading and per-schema refresh (they need browsing or search to trigger them; §5 makes them safe); a wide scope is loaded eagerly, two queries per namespace.
- Per-user blocking stays per source for now; per-namespace blocking is a later option. Warehouse grants (Unity Catalog, Snowflake roles) remain the real access control.

### 5. Access by scope, not by table list ✓
**Why.** The sandbox used to get every loaded table as a `[catalog, schema, name]` triple and allow exactly that set, so the metadata *cache* was the *access list*:
- tables in scope but not loaded (created since the last load, past the namespace cap, in a namespace that failed to load) were refused;
- lazy loading was impossible;
- the list travels in one env var, which Linux caps at 128 KB (≈ 3 000 tables);
- there was no table-level rule.

**One rule decides access.** `scopeRule(ds)` (`src/db/DbAdapter.jo`) turns the Scope into a `ScopeRule`: include and exclude glob triples. The sandbox guard, direct queries (`DB.validateQuery` → `DB.checkTables`) and the discovery tools all check it. Metadata only feeds the prompt and the tools.
- **Table-level patterns.** A pattern with as many parts as the kind's full name (`nameDepth`: SQLite 1; MySQL, ClickHouse, Postgres, Redshift 2; warehouses 3) matches tables, and fewer parts match namespaces. Databricks: `tpch`, `samples.tpch`, `samples.tpch.orders`. Postgres: `public`, `public.orders`. A 2-part Postgres/Redshift pattern used to mean `catalog.schema`.
- **Exclusions.** A leading `!` excludes: `samples.*, !samples.tpch_sf1000*`. An exclusion beats any inclusion. Namespaces excluded whole are not loaded, and table-level exclusions are dropped from loaded metadata.
- **Default namespace.** It is the namespace part of the first inclusion, if that has no wildcard: `scopeDefault(scope, kind)` now takes the kind, so `public.orders` gives `public`. The default namespace is covered whole unless a pattern names it, so an empty scope still means the kind's default and MySQL/ClickHouse keep their database. `public.orders` alone covers only that table.
- **Guard** (`ScopeRule` in `sandbox/runtime/SqlGuard.jo`, same matching as the server's):
  - a reference that still has no schema after resolution (a bare name on a source with no default) is refused with "Qualify these tables…", never guessed;
  - every other reference must match an inclusion and no exclusion;
  - unchanged: system namespaces need a wildcard-free namespace part; `_sa_*` stays blocked; matching is case-insensitive.
- **What the sandbox receives.** `HARPE_DATASOURCES` carries `"scope": {"include": [[c, s, t], …], "exclude": […]}` instead of `"tables"`, so its size no longer grows with table count. Every source the user isn't blocked from is included, whether or not its metadata loaded.
- **Bare names resolve where the guard assumes.** Postgres and Redshift, in both the server adapters and the sandbox drivers, set a quoted `search_path` to the default namespace, falling back to `public`. Before, Redshift never set it: with scope `sales`, the guard approved bare `orders` as `sales.orders` while Redshift read `public.orders`. And Postgres sent an unquoted `SET search_path TO` that failed on an empty schema.
- **Stored metadata follows the current scope.** `loadStoredSchema` drops stored tables the scope no longer covers.
- **Fail closed.** An empty rule allows nothing. Uploads get an explicit `main.*`. Two old bypasses are gone: the guard's "empty list = no check" (uploads) and `validateQuery`'s "no metadata yet = no check".
- **Smaller sandbox API.** `SqlCap` is down to `query`, `mutate` and `exportResult`:
  - removed `allowedTables()`, `tableSchema()` and every driver's `fetchSchema()`;
  - the default `Task.jo` prints the data source IDs;
  - `AGENT.md` and the skills point to the prompt and the discovery tools.
- **Tests:**
  - `SqlGuardTest`: namespace and table patterns, exclusions, system namespaces, unknown default catalog, bare-name-without-default, case, empty rule.
  - `TableNamesTest`: `scopeRule` per kind, `scopeDefault`, `validateQuery` against rules.
  - `SqlCapImplTest`: no `allowedTables`/`tableSchema`; a qualified name in the default schema passes.
  - Checked end to end: a guest program run through the built runtime with an exclusion in `HARPE_DATASOURCES`.
- **Not done:**
  - Per-user scopes: done in §8.
  - Table-valued functions (Databricks `read_files`, Postgres `dblink`, …) don't appear as table references, so the guard can't see them. Follow-up: reject functions in `FROM` outside a per-dialect allowlist.
  - Server and sandbox rules are twin implementations with parallel test cases, not one shared vector file.

### 6. Discovery tools for the agent ✓
The model finds tables through server tools, not sandbox code (`src/DiscoveryTools.jo`, wired beside `runCode` per session and scoped to the session's user). The tools read loaded metadata, with no warehouse queries unless something in scope isn't loaded yet.
- **The tools** (camelCase, like harpe's `skillsRead`):
  - `listNamespaces(datasource)`: schemas with table counts, the scope, and the default schema.
  - `listTables(datasource, namespace, pattern)`: `namespace` `""` lists every schema; `pattern` is a substring or glob, `""` for all. Each line shows the view flag, row estimate and comment. Capped at 300 lines. A namespace in scope that isn't loaded yet is loaded live.
  - `describeTables(datasource, tables[])`: up to 25 tables per call, in the prompt's format (type, PK / not null). A table missing from metadata loads its namespace live, once per namespace per call. That covers a namespace nobody has loaded yet, and on non-warehouse kinds a table created since the last load. On warehouses, a name missing from a loaded namespace reports "not found" without re-scanning, so a typo can't trigger dozens of `DESCRIBE`s. A failed load reports its error rather than "not found".
  - `searchTables(datasource, keyword)`: matches table names, column names and comments. `datasource` `""` searches every source, uploads included. Capped at 50 hits.
- **Lazy loading.** `DbPool.loadNamespace(dsId, catalog, schema)` loads one namespace the scope covers and merges it into the cached and stored metadata. `DbPool.entries(dsId)` returns the cached tables. `refreshSchema` shares the per-namespace loader (`loadEntries`).
- **Same limits as queries.** Every tool applies the user's access (§5 scope ∩ §8 grant), and names come back in the shortest form the guard accepts. Stored metadata from before a scope narrowed is filtered too.
- **Prompt.** A source with at most 50 tables and 500 columns is listed in full, as before. A larger one gets an overview: its schemas with table counts and a pointer to the tools. The temp-table heuristic and the names-only fallback are gone.
- **Uploads.** The tools read `__uploads__` live from the session's `uploads.db`. **Changed from the plan:** the per-turn uploads note stays in the prompt, so the agent notices files uploaded mid-chat without having to call a tool.
- **Tests:** `tests/integration/DiscoveryToolsTest.jo` covers list, describe and search from loaded metadata; live describe of a table created after the load; scope filtering (table exclusion, other schema, namespace refused); blocked and unknown sources; live uploads.
- **Manual resync** (added after M6). The schema refresh question below was answered "manual": `POST /api/tables/resync {ds, namespace}` (`Catalog.resync`) reloads one schema with `DbPool.loadNamespace` and replaces its cached and stored tables, so new tables appear and dropped ones go. Any user who can see the schema may resync it. `namespace` `""` resyncs the whole source (`refreshSchema`) and is admin-only, since a wide warehouse scope means many metadata queries. It shares the message rate limit. In the table finder, a ↻ button in a schema's list and in a table's view resyncs that schema. The finder used to unmount on every catalog reload (`tableListLoading`), which reset it to the overview after a resync or a status change; now only the first load shows the loading state. Tests: three resync cases in `DiscoveryToolsTest`.
- **Later, not planned:** namespace comments, which aren't loaded. Only sources whose schemas carry comments would benefit.
- **Dropped: the tree sidebar (planned as §7).** The discovery tools cover the agent, and naming a table in the question does what pinning would have. People get the table finder (§7) instead.

### 7. Table finder in the help panel ✓
**Why.** The help panel showed each source with four table names. On a warehouse, people had no way to see what else exists, or what a table's columns are, without asking the agent.

**Shared data layer.** `src/Catalog.jo` returns what a user can find as data: sources, schemas with counts, a schema's tables, ranked search hits, and table descriptions. It applies the access rule and the loading rules (live load of a schema in scope that isn't loaded; no re-scan on warehouses). `DiscoveryTools` renders it as text for the agent, and `CatalogHandlers` as JSON, so the agent and the panel can't drift apart.
- Search ranks exact name, name prefix, name contains, column, then comment, and reads loaded metadata only.
- Unknown and hidden sources give the same error, so the API doesn't reveal which hidden sources exist.
- Fixed on the way: listing a schema loaded live returned tables outside a limited grant (the load applied only the source scope).

**API**
- `GET /api/tables`: per source, table count, schemas with counts, first four names.
- `GET /api/tables/search?q=&ds=`: up to 50 hits by rank, with the total.
- `GET /api/tables/list?ds=&namespace=&offset=`: one schema's tables, 200 per page.
- `GET /api/tables/describe?ds=&name=`: one table's columns (404 with the reason if not found or not allowed).

**UI** (`assets/components/TableFinder.js`, in the welcome screen and the help overlay)
- A search box over every source (debounced, from two characters).
- Source cards with schema chips (or table chips for one-schema sources); a schema opens its table list with a name filter and paging.
- A table opens its columns, with **Preview rows** (direct query into the data pane; the finder stays open, the button shows the query running, then a note that the rows, or the error, are in the data pane), **Ask about it** and **Copy name**.

**Not done:** uploads aren't in the finder (they belong to a session, and direct queries don't run on them). Search doesn't reach schemas that aren't loaded.

**Tests:** `DiscoveryToolsTest` (Catalog suite): ranking and cap, a limited grant on a schema loaded live, hidden and unknown sources.

### 8. Per-user access on scopes ✓
**Why.** Per-user access was a per-source blocklist (`_sa_users.ds_blacklist`) plus three roles, designed before sources covered whole catalogs:
- **All or nothing.** It couldn't give someone `samples.nyctaxi` without the rest of the workspace.
- **Changes didn't take effect.** `Auth.verify` returned the user as they were at login (tokens last 24 h), so blocks, role changes and even user deletion only applied at the next login.
- **Scattered checks.** Seven call sites tested the blocklist, each slightly differently.

**Grants** (`_sa_user_access(user_id, ds_id, access, scope, can_write)`, `src/Auth.jo`)
- Per (user, source):
  - read access `none`, `full`, or `limited` with patterns in the Scope grammar;
  - a separate write flag, so write is per source (decided).
- A grant's patterns are relative to the source's default namespace, but never add it implicitly (`grantRule`): `nyctaxi` means only nyctaxi.
- No grant means full read without write (decided: new sources stay open to all users). Admins have full access with write everywhere.

**Roles**
- Only `admin` and `user` (decided).
- Migration (`Bootstrap.migrateRoles`, runs once):
  - a blocked pair becomes a `none` grant;
  - each editor gets full + write grants on every source they weren't blocked from, so no editor loses write;
  - viewer and editor become `user`, and `ds_blacklist` is dropped.

**One resolution point** (`src/Access.jo`)
- `Access.of(user, ds)` returns an `AccessRule`, or None for no access. The rule is the source's scope rule, plus the grant's rule for a limited grant, and every rule must allow a table. It also carries the per-source write flag.
- `Access.sources` and `Access.schemas` (cached schemas cut down to the user's tables) feed the callers:
  - the prompt listing and overview;
  - `guestEnv`: sources with no access are left out; `scope` is now a list of rules; `can_write` is set per source;
  - direct queries (403 without access);
  - the discovery tools;
  - `/api/tables`;
  - `/api/datasources/status` (now filtered too, so names and connection errors of hidden sources don't leak).
- `DbPool.schemas()` no longer takes a blocklist. The metadata cache stays per source, and users' views are filtered on read.
- The sandbox guard (`SqlGuard.checkIn`) takes a list of `ScopeRule`s, and a table must pass all of them. An empty list allows nothing.

**Changes apply immediately**
- Tokens store only the user id. `Auth.verify` re-reads the role and grants on every request (one local SQLite read), so a deleted user's token stops working at once.
- Each resident session remembers the `accessKey` it was built with. On the user's next message, a session built under older access is rebuilt with the new tools and sandbox env. A running turn finishes with its old access (decided).

**Admin API and UI**
- `POST /admin/users/access {id, ds_id, access, scope, can_write}` replaces `/admin/users/blacklist`. Setting full without write deletes the row, since that's the default.
- `GET /admin/users` returns each user's grants.
- Roles are validated as `user` or `admin`.
- Deleting a user, or a source, deletes its grants.
- Users modal:
  - roles are user / admin;
  - per source: Full / Limited / None, a patterns input (with the source's scope as the placeholder hint) and a Write checkbox;
  - the source list comes from `/admin/datasources`, so sources without loaded tables are listed too.

**Tests**
- `TableNamesTest`: `grantRule` never adds the default namespace; source ∩ grant, including a user exclusion inside a source wildcard and a grant outside the source.
- `SqlGuardTest`: several rules must all allow; no rules allow nothing.
- `AuthTest`: user and admin defaults; grant, role and delete changes through the same token without a new login; idempotent migration of the blocklist and roles.
- `DiscoveryToolsTest`: a limited grant narrows list, describe, namespaces and search.

**Last admin.** `/admin/users/role` and `/admin/users/delete` refuse (409) to demote or delete the only admin (`AdminApi.isLastAdmin`), and the Users panel shows the error.

**Not done**
- The UI hasn't been clicked through.
- Groups, row- and column-level rules: warehouse grants remain the control for those.

### 9. Snowflake sources span databases ✓
**Why.** A Snowflake source had a Database field, like Postgres, but a Snowflake session isn't bound to a database. The field limited bare schema entries to one database, and two bugs followed: a qualified first scope entry (`DB.SCHEMA`) was stored whole as the schema name, and wildcards over other databases found nothing (`information_schema.schemata` covers only the session's database).

**Now Snowflake works like Databricks.**
- No Database field. Scope entries are `DATABASE.SCHEMA` (or `DATABASE.*`, `DB.SCHEMA.TABLE`, `!…`), and saving refuses a bare schema. The first exact entry is the session default, where bare names resolve (`defaultNamespace` splits it, like Databricks' `catalog.schema`). The Host field is labelled Account.
- Schemas are listed with `SHOW SCHEMAS IN ACCOUNT`, so `ANALYTICS.*` and `*.PUBLIC` work. Database names are uppercased when quoted for `information_schema`, matching Snowflake's unquoted names.
- The sandbox driver gets the default from the namespace the server sends, not the database/schema fields.
- **Migration** (`Bootstrap.migrateSnowflakeScopes`, once per source): a saved source with Database `X` gets `X.` added to every bare schema in its scope and in users' limited grants on it; its default becomes `X.<schema>` and the field is cleared. Same tables, same default.
- **BigQuery**, same split: a first entry `project.dataset` sets a default dataset in another project; the Project ID field stays the billing project. The sandbox driver's timeout used a parameter `QueryJobConfig` doesn't have (`timeout_ms`); it now sets `job_timeout_ms`.

**Tests:** `TableNamesTest` (default from the scope, legacy fallback, BigQuery split, `qualifyScope`, a scope across databases); `DatasourceRepoTest` (the migration, idempotent, Postgres untouched).

**Not done:** a live run against Snowflake (the M4.3 checklist). Key-pair authentication.

### 10. Redshift removed ✓
**Why.** Redshift was the one listed kind never run against a real instance, and it's hard to keep tested: no free tier (only a short Serverless trial), and nothing that stands in for it locally. Postgres isn't close enough: the adapter used Redshift-only catalog views (`svv_table_info`), and the Postgres catalog queries use columns Redshift lacks (`relispartition`). Its driver, `redshift_connector`, pulled boto3 and botocore (~30 MB) into every install, and Redshift users (AWS-centred companies) are unlikely early users.

**Removed:** the `redshift` kind (`supportedKinds` in `DbAdapter.jo` is now the one list of kinds), `RedshiftDb.jo`, the sandbox `RedshiftDriver.jo` and `Cap.redshift`, the form entry, `redshift_connector` from `requirements.txt`, and the integration suite. A saved Redshift source is skipped when sources load (it would fail every connection, and an unknown kind aborts the sandbox for every turn); it stays in the Data Sources panel so it can be deleted. Test: `DatasourceRepoTest`.

**To bring it back:** the adapter, driver and tests are in git history (before M5.10). It needs a live account for the M4.3 checklist first.

### Open questions
- Threshold for full-schema-in-prompt: table count, column count, or token estimate?
- Should a source allow several connection-level defaults (e.g. Postgres multiple databases), or stay one database per source? (Proposed: one database per source; cross-database is a different connection.)
- ~~Metadata refresh policy for warehouses: manual only, or on a long TTL (e.g. daily)?~~ Manual: resync a schema in the table finder, or Test the source (§6).

---

## Milestone 6 — Packaging, Release & Documentation

**Goal:** a new user runs Quarry with one command, from a published, versioned image with docs to match. Depends on M4.3 (live data source testing) and M5 (the data source model a release should ship with) for the first tagged release.

### Constraints that shape packaging

| Constraint | Where | Consequence |
|---|---|---|
| LLM-written Jo code is compiled at runtime | `RunCodeTool` in `src/Server.jo` | Runtime needs Python 3.12+, JDK 17 and Jo 0.14 (~185 MB). No pip package or single binary → Docker is the primary distribution. |
| State lives under the code folder | `data/admin.db`, `data/<session>/`, `logs/` | Containers need one mountable data directory, separate from code. |
| Server binds `127.0.0.1` by default | `config.yml` `server.host` | Unreachable from outside a container without an env override. |
| First run has no data sources | `src/Bootstrap.jo` seeds only the admin user | New users land in an empty app. |
| JS vendor files fetched at setup; Vue unpinned (`vue@3`) | `Makefile` `vendor` target | Builds can drift silently; releases must bundle pinned copies. |
| All 7 DB drivers always installed | `requirements.txt` | Large image; a slim variant is possible later. |

### 1. Docker Image ✓
Exit gate: a fresh machine with only Docker runs Quarry, survives a container restart with users and data sources intact, and answers a question against the demo database. Re-run the M4.3 checklist from the image for at least one cloud source (network access, credential files).

**Decisions** (the open questions below): laptop first; Docker for end users, native install for contributors; images on GHCR (M6.2); the demo source on by default.

- **Code changes**
  - `QUARRY_DATA_DIR` (`src/Paths.jo`): `admin.db`, session folders, uploads, `demo.db` and logs (`<dir>/logs`) all live under it. Unset, state stays in `./data` and `./logs` as before. `DB.admin` is gone; `Paths.adminDsn` replaces it.
  - `QUARRY_HOST`, `QUARRY_PORT`, `QUARRY_MODEL`, `QUARRY_PROVIDER`, `QUARRY_API_KEY` override `config.yml`, so no config file mount is needed. (`QUARRY_ADMIN_USER`/`QUARRY_ADMIN_PASSWORD` were removed in M6.2: the admin is always `admin`, password from `ADMIN_PASSWORD`.)
  - `GET /healthz` (public, no database checks).
  - **Demo source:** on a first run (no data source ever saved, deleted ones included) `data/seed.sql` is built into `<data>/demo.db` and registered as "Demo". `QUARRY_DEMO=0` skips it.
  - **No blank admin password:** the first run refuses to start without one (it used to create an admin with an empty password if `ADMIN_PASSWORD` was unset). Later runs don't need it.
- **`Dockerfile`**: `python:3.12-slim-bookworm` + OpenJDK 17 JRE, Jo 0.14.3; system-wide `pip install` (the guest runs `python3` with only PATH); agent, sandbox runtime and guest built at image build as user `quarry` in `/app`, the user and path the container runs as, because runCode replays the compiler command that build recorded (absolute paths); pinned markdown-it and Chart.js downloaded at build (Vue is committed); `VOLUME /data`, `HEALTHCHECK` on `/healthz`; `CMD jo run agent`. 1.4 GB (arm64).
- **`docker-compose.yml`**: `.env` for secrets, the `quarry-data` volume, port 8765, a commented BigQuery key mount.
- **`.dockerignore`**: no `.env`, local data, logs or build output in the image.
- CI pins Jo with `JO_VERSION=0.14.3`: the installer ignores arguments, so `sh -s -- 0.14.0` installed the latest release.
- **Verified** (local build, arm64): no admin password → a one-line error and exit; with one → healthy, login, Demo source loaded, direct query; a new container on the same volume without the password → same admin and sources; a question answered through runCode (the agent's program compiled and ran in the container); sessions and logs under `/data`. Tests: `DeployConfigTest` (paths, overrides, demo once). **Not done:** an amd64 build (CI, M6.2) and a cloud source from the image.

### 2. Release & Versioning ✓
- On tag `v*`: GitHub Actions builds amd64 + arm64 and pushes `ghcr.io/everdance/quarry:<version>` and `:latest`. Verify the Jo installer works on linux/arm64 before enabling arm64.
- GitHub Release with notes from `CHANGELOG.md`.
- `VERSION` file, shown in the startup banner and sidebar footer.

**Done:**
- `VERSION` (0.1.0), read by `Version.read` ("dev" without the file). Shown in the banner, the sidebar footer (via `/api/auth`) and `/healthz`.
- `CHANGELOG.md` with an **Unreleased** section and 0.1.0.
- `.github/workflows/release.yml`, on a `v*` tag:
  - checks that the tag matches `VERSION` and that `CHANGELOG.md` has its section;
  - builds amd64 and smoke-tests it (`/healthz` reports the version) before pushing anything;
  - pushes amd64 + arm64 (QEMU) as `X.Y.Z`, `X.Y` and `latest` (suffixed tags are pre-releases and don't move `latest`);
  - **v0.1.0 released** (first run of the workflow: 7m17s to build and push). The Dockerfile then got a build stage on `$BUILDPLATFORM` that installs Jo and compiles natively (Jo is a JVM jar compiling to Python, and the recorded compiler command uses only `/app` and `~/.jo` paths, so the output copies across platforms); only apt and pip run under QEMU. Verified with a cross build (amd64 from an arm64 machine, 62 s): `/healthz` answers and replaying the guest compile inside the image works.
  - creates the GitHub Release.
- CI builds and smoke-tests the amd64 image on every PR (the amd64 gap from M6.1).
- The Jo installer works on linux/arm64: the M6.1 image was built on it.
- **Verified:** local arm64 image reports 0.1.0 in the banner, `/healthz` and `/api/auth`. The release workflow itself runs only on the first tag.
- **Note:** the repository is private, so the GHCR package starts private; make it public in the package settings when the repository is.

**Config cleanup (same PR):**
- **BigQuery keys live in the data source.** Agent queries run in a sandbox whose environment is only `PATH` plus `HARPE_*`, so `GOOGLE_APPLICATION_CREDENTIALS` never reached it: with a key file, the catalog and direct SQL worked but agent queries failed (the documented Docker setup). The form now takes a service-account key (JSON), stored in the source's password column (never prefilled; blank keeps it), checked on save (`bigqueryKeyError`), and used by both the server adapter and the sandbox driver. No key → Application Default Credentials (`gcloud` login, or the metadata server). `GOOGLE_APPLICATION_CREDENTIALS` is gone from `.env.example`, compose, CI (now `_DA_TEST_BQ_KEY`) and the docs.
- **The admin is `admin`, with `ADMIN_PASSWORD`.** `config.yml` no longer has an `admin:` section (an old one is ignored); `QUARRY_ADMIN_USER`/`QUARRY_ADMIN_PASSWORD` are removed. Existing installs are unaffected: the password is read only when the user table is empty.
- `snowflake-connector` 5.x: `enable_server_session_keep_alive_auto_detection=False` set explicitly (no async queries), which silences its FutureWarning.

### 3. Native Install (contributors)
- `make doctor`: checks Python 3.12+, Java 17, Jo 0.14.x and sqlite3, and prints the fix for each miss.
- Pin Vue, Chart.js and markdown-it versions in the `Makefile`; treat all three vendor files the same in `.gitignore` (today only Vue is committed).
- Later: a slim image without the BigQuery, Snowflake and Databricks drivers.

### 4. Documentation
Markdown under `docs/` (GitHub renders it); a docs site only if needed later.

| Page | Covers |
|---|---|
| Getting started | One Docker command; native install |
| Configuration | Moved out of the README |
| Data sources | Per kind: connection fields, required permissions, BigQuery service-account keys |
| Users & access | Roles, per-user data source blocking |
| Security & privacy | Sandbox model, SQL validation, which query results are sent to the LLM provider |
| Architecture | Diagram: browser → server → LLM / sandbox → databases |
| Troubleshooting / FAQ | Common setup failures |
| Contributing | Build, tests, project layout |

Visual assets (`docs/assets/`):
- Screenshots: login, chat with a result, chart tab, Data Sources panel, Users panel.
- ~20 s GIF: question → SQL → chart, for the top of the README.
- Quarry wordmark and favicon (`index.html` has none today).
- `make screenshots`: Playwright script against the seeded demo data, so images are regenerated when the UI changes.

README rewrite: hero GIF, Docker quick start in under 5 lines, features with screenshots, links into `docs/`.

**Progress:**
- **Pages ✓:** the eight pages above are in `docs/` (plus `docs/README.md` as the index). The README is now a short pitch, the Docker quick start and links into `docs/`. Facts were checked against the code (error messages quoted, permissions, what reaches the LLM).
- **Visual assets ✓:** done as planned below, plus an audit log shot (filtered to the screenshot user; skipped if another user's row would show) on Users and access, whose user filter now takes a name as well as an ID (screenshots in the README and on the Getting started, Data sources, Users and access, Security and Architecture pages; the GIF in the README and the docs home; `assets/favicon.svg` for the app and the site). The run also found and fixed: Databricks tables cached without columns now reload on describe (`Catalog.describe`), and the admin sidebar footer overlapped (the version moved to the header). The plan, as agreed:
  - `scripts/screenshots.py` (Playwright for Python, in `requirements-dev.txt`; `playwright install chromium` once), run by `make screenshots`.
  - It drives a **running** instance, not a fresh demo: `QUARRY_URL` (default `http://127.0.0.1:8765`), `QUARRY_SHOT_USER`, `QUARRY_SHOT_PASSWORD`. Credentials never go in the repo. The login must be an admin, for the Data Sources and Users panels.
  - What appears is what that login can see, so it must only see public data: the maintainer's instance uses the Snowflake, Databricks and ClickHouse samples plus a local SQLite file. Hosts and account IDs are blurred in the Data Sources panel anyway.
  - Shots at 1440×900, 2× scale, into `docs/assets/screenshots/`: sign-in, a chat answer with its table, the same as a chart, the table finder (search, columns, preview), direct SQL, Data Sources, Users. Questions are asked live, so the images vary a little between runs: review before committing.
  - A ~20 s GIF (Playwright video → `ffmpeg`) of question → answer → chart for the README.
  - An SVG favicon. Then the README hero and the screenshots placed into the docs pages.
- **Gaps found while writing, fixed in the follow-up PR:**
  - **Passwords can be changed:** `POST /api/password` (your own; needs the current one; signs out your other sessions) from a key icon in the sidebar footer, and `POST /admin/users/password` (an admin sets anyone's; signs them out everywhere) from the Users panel.
  - **`provider` decides:** Harpe's `Model.default` picks the provider by which key variable is set (OpenAI first), so `Config.applyModel` removes the other providers' keys. `provider: anthropic` with `OPENAI_API_KEY` also set used to talk to OpenAI.
  - **Query timeout in the Data Sources form,** for the kinds whose driver enforces it (not Databricks, set on the warehouse, or SQLite).
  - **The environment wins over `.env`** (`Config.loadDotenv` replaces Harpe's loader, which overwrote set variables).
- **Unused code removed** (same PR): the approval plumbing (Session state, `/api/approval`, the WebInteract callback, the sandbox runtime's broker connection; nothing in the sandbox can request one, and the UI never rendered one), `/api/subscribe` and the subscriber sinks behind it, `/api/info`, `Session.listFiles`, `DbPool.refreshAllSchemas`, `parseSqlResult` in the store, test-only helpers moved into the test, 14 unused CSS rules, and the Makefile's `seed` of an unused `data/local.db` (`make reset` now means a fresh first run).

### 5. Cleanup Found While Planning ✓
- **CI silently skipped the Postgres/MySQL/BigQuery tests.** The workflow set `_DA_TEST_*_DSN` variables, but the tests read one variable per field (`_DA_TEST_PG_HOST`, …). Fixed. CI now also fails if the Postgres or MySQL suites report "skipped". BigQuery runs once the `BQ_TEST_PROJECT`, `BQ_TEST_DATASET` and `BQ_TEST_CREDENTIALS` (service-account JSON) repository secrets are set.
- **What the skipped tests hid:** `exec()` on the Postgres, MySQL, Redshift and Snowflake adapters never committed (the interface said "call commit()" but has no `commit()`), so a table created in a test's setup was gone when the test ran. `exec()` now commits each statement. No server code path writes through it.
- `.env.example` lists only what is read: the provider key (OpenAI first, matching `config.yml`), `ADMIN_PASSWORD` (and, until M6.2, `GOOGLE_APPLICATION_CREDENTIALS`).
- `src/Config.jo`: a missing `config.yml` now says to restore it from git (there is no `config.yml.example`).
- This file: query timeout (4b) and Copy as Markdown bodies marked done; Milestone 3 renumbered (Drag & drop is §5 / M3.5).

### Open Questions
- Main audience: individuals on a laptop, or small teams on a shared server? Teams would need HTTPS, reverse-proxy and backup docs.
- Docker-only for end users, native install for contributors only?
- Publish images to GHCR under `everdance/quarry`?
- Register the demo data source on first run by default?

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
| UX | Datasource hint near input | Low | Low | removed |
| UX | Copy result as Markdown | Medium | Low | ✓ |
| UX | Suggested starter questions | Medium | Medium | removed |
| UX | Multi-result navigation | Medium | Medium | ✓ |
| M3.1 | Test database suite | High | Medium | pending |
| M3.2 | Table metadata in schema context | High | Medium | ✓ |
| M3.3 | LLM data feeding strategy | High | Low | ✓ |
| M3.4 | Schema scoping for large sources | High | High | ✓ partial |
| M3.5 | Drag & drop + Excel upload | Medium | Low | ✓ |
| M4.1 | Dynamic datasource add/remove | Medium | Medium | ✓ |
| M4.2 | Admin DB as PostgreSQL | Low | Medium | pending |
| M4.3 | Live testing: MySQL, ClickHouse, Snowflake, Databricks | High | Medium | partial |
| M5.1 | Stop row counts on warehouses | High | Low | ✓ |
| M5.2 | Metadata store with bulk loading | High | High | ✓ |
| M5.3 | Qualified names end to end | High | High | ✓ |
| M5.4 | Scope instead of a schema field | High | Medium | ✓ |
| M5.5 | Access by scope, not by table list | High | Medium | ✓ |
| M5.6 | Discovery tools for the agent | High | Medium | ✓ |
| M5.7 | Table finder in the help panel | Medium | Medium | ✓ |
| M5.8 | Per-user access on scopes | High | Medium | ✓ |
| M5.9 | Snowflake sources span databases | Medium | Low | ✓ |
| M5.10 | Redshift removed | Low | Low | ✓ |
| M6.1 | Docker image | High | Medium | ✓ |
| M6.2 | Release & versioning | Medium | Low | ✓ |
| M6.3 | Native install (contributors) | Low | Low | pending |
| M6.4 | Documentation & visual assets | High | Medium | ✓ |
| M6.5 | Cleanup found while planning | Medium | Low | ✓ |

---

## Out of Scope (for individual open-source use case)

The following ideas were considered but deprioritized — they target team/enterprise workflows rather than individual data users:

- **Workspace / task / job / automation** — meaningful only with multiple users or scheduled pipelines
- **External connectors (Slack, email)** — adds infrastructure complexity with no solo-user benefit
- **Data migration tooling** — different tool category; out of focus
- **History summarization** — worth revisiting if context limits become a practical problem; defer until then