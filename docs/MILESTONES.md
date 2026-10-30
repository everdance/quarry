# Development Milestones

Feature roadmap prioritized by impact and effort, derived from a full codebase review.

---

## Milestone 1 — Critical Gaps

These are low-effort, high-impact changes that close significant security and reliability gaps.

### 1. Audit Log Writes
The `_sa_audit_log` table is created by `Bootstrap.jo` but never written to. Every SQL execution should log: user, session, SQL text, tables touched, row count, success/failure, and timestamp.

- File: `src/Session.jo` (hook into turn execution after each `query`/`mutate` call)
- Without this, the security story is incomplete for any real deployment.

### 2. Connection Pooling
A fresh DB connection is opened per HTTP request. Snowflake and Databricks connections take 500ms–2s. Add a simple per-datasource pool (min=1, max=5) to eliminate cold-connect latency.

- Files: `src/DbAdapter.jo` + each `src/*Db.jo`
- Not needed for SQLite (already fast + autocommit).

### 3. Rate Limiting & Query Timeouts
No limits on message frequency, result set size, or query execution time. A rogue query or LLM bug can saturate the DB or exhaust the LLM API budget.

- Add: per-user message rate limit (e.g. 20/min), DB-level query timeout (e.g. 30s), max-rows enforced at the driver level (not just UI display cap).
- Files: `src/Server.jo` (rate limit), `src/DbAdapter.jo` (timeout + row cap).

### 4. DELETE Support (Behind the Write Flag)
`mutate()` blocks DELETE entirely. Real data workflows (deduplication, cleanup, archival) require it. It's already behind `can_write` and sqlglot validation already exists — small change, high utility.

- File: `sandbox/runtime/*.jo` — add DELETE to the allowed DML set in the runtime validators.

---

## Milestone 2 — High Value

### 5. Multi-turn Approval Memory
The approval workflow resets each turn. Add a per-session approval policy so users can say "always allow UPDATE on orders" without re-approving identical patterns.

- Files: `src/Session.jo`, `assets/components/CodeTrace.js`

### 6. Saved Queries
Allow users to name and save generated SQL for one-click re-runs, bypassing the LLM for repeat analyses.

- Requires: new table in `admin.db`, new API endpoints in `src/Server.jo`, UI in sidebar.

### 7. Role Hierarchy Enforcement
Roles (`admin`, `editor`, `viewer`) are defined but only `admin` is enforced. `viewer` should block all mutate operations regardless of `can_write`. `editor` should be the only non-admin role that can write.

- Files: `src/Auth.jo`, `src/Server.jo`
- Low effort; the role field already exists in `_sa_users`.

### 8. Token Expiry / Session TTL
Tokens are revoked on logout but never expire automatically. Add a `created_at` to the in-memory token registry and enforce a configurable TTL (default: 8h or 24h).

- File: `src/Auth.jo`

---

## Milestone 3 — UX Improvements

### 9. Table/Column Search in Sidebar
`GET /api/tables` returns all tables and columns. On a warehouse with 300+ tables there is no way to filter. Add client-side fuzzy search to the table list.

- File: `assets/components/Sidebar.js`

### 10. Result Pagination
Results are capped at 100 rows for display; full data goes to CSV. Add server-side pagination (`limit`/`offset`) on the export endpoint so users can browse large results without downloading.

- Files: `src/Server.jo`, `assets/components/DataPane.js`

### 11. BigQuery & ClickHouse Safe Parameters
Both adapters currently inline values instead of using parameterized queries — a SQL injection risk when LLM output includes user-supplied values. Translate to native parameter styles: `@param` for BigQuery, `{name:Type}` for ClickHouse.

- Files: `src/BigqueryDb.jo`, `src/ClickhouseDb.jo`
- Security priority despite being listed here; flagged as Medium effort.

### 12. Azure AD / Windows Auth for SQL Server
MSSQL support is currently limited to DSN-embedded credentials. Azure AD is the standard for any cloud Azure SQL deployment — blocks enterprise adoption without it.

- File: `src/MssqlDb.jo`
- High effort; likely requires `pyodbc` or `msal` integration.

---

## Milestone 4 — Nice to Have

### 13. Per-datasource Model Override
Allow `config.yml` to specify a different LLM model per datasource (e.g. a stronger model for Snowflake/BigQuery). Small config change, targeted quality gain.

- Files: `src/Config.jo`, `src/Session.jo`

### 14. Schema Drift Detection
The heartbeat daemon checks liveness but not schema changes. Periodic schema re-fetch + a "schema changed" UI notification would prevent stale prompts causing LLM errors after migrations.

- File: `src/Main.jo` (extend heartbeat daemon)

### 15. Export Formats (JSON, Parquet, Excel)
Only CSV export exists today. Adding JSON and Excel (xlsx via `openpyxl`) would cover the most common downstream use cases with minimal added complexity.

- File: `src/Server.jo` (`GET /api/file` endpoint)

### 16. Completion Webhooks
For queries that take >30s, users must stay on the page to see results. A configurable webhook (email or Slack) on turn completion would support long-running analytics tasks.

- Files: `src/Session.jo`, `src/Config.jo`

---

## Summary

| # | Feature | Impact | Effort | Milestone |
|---|---------|--------|--------|-----------|
| 1 | Audit log writes | Critical | Low | 1 |
| 2 | Connection pooling | High | Medium | 1 |
| 3 | Rate limiting / query timeout | High | Low | 1 |
| 4 | DELETE behind write flag | High | Low | 1 |
| 5 | Approval memory | Medium | Medium | 2 |
| 6 | Saved queries | Medium | Medium | 2 |
| 7 | Role hierarchy enforcement | Medium | Low | 2 |
| 8 | Token expiry | Medium | Low | 2 |
| 9 | Table/column search | Medium | Low | 3 |
| 10 | Result pagination | Medium | Medium | 3 |
| 11 | BigQuery/ClickHouse safe params | High (security) | Medium | 3 |
| 12 | Azure AD auth for MSSQL | Medium | High | 3 |
| 13 | Per-datasource model | Low | Low | 4 |
| 14 | Schema drift detection | Low | Medium | 4 |
| 15 | Export formats (JSON, Excel) | Low | Low | 4 |
| 16 | Completion webhooks | Low | Low | 4 |
