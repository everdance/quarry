# Changelog

The release workflow uses the section for a tag's version as that release's notes. Add an entry under **Unreleased** as you go; at release time, rename it to the new version and bump `VERSION`.

## Unreleased

### Changed
- Upgraded to Jo 0.15 and Harpe 0.16 (and jtest 0.3). A native setup needs Jo 0.15: `curl -sSf https://jo-lang.org/install.sh | JO_VERSION=0.15.0 sh`; `make doctor` checks for it.

## 0.1.1

### Security
- Functions can no longer read tables outside the user's access. The SQL checks saw tables only by name, so a table function or a function given a table name or SQL text got past them: on ClickHouse `SELECT * FROM remote('127.0.0.1', hr.salaries)` or `merge('hr', '^sal')`, on PostgreSQL `SELECT table_to_xml('salaries', …)` or `query_to_xml('select * from salaries', …)`, all on read-only connections. Table functions other than a few that make rows from values are now refused, as are functions that take a table name or SQL text, change session settings, or reach files and other servers. This affected the agent's programs and the query editor.
- On PostgreSQL, a bare `pg_…` name is checked as `pg_catalog`, where the database finds it. The checks took `pg_stats` for a table in the default schema, so a scope like `public, !public.salaries` let it through, and `pg_stats` holds sample values of every table the account can read, `salaries` included. `pg_stat_activity` (other sessions' SQL) got through the same way. A table of your own named `pg_…` is listed with its schema (`public.pg_orders`), the name that reaches it.
- A BigQuery wildcard table (`dataset.events_*`) needs its whole dataset in scope with nothing in it excluded. It reads every table it matches, so it could reach a table the scope excluded by name.
- A CTE no longer hides a real table from the SQL checks. Any unqualified name that matched a CTE anywhere in the statement was skipped, so `SELECT * FROM secret WHERE 1 IN (WITH secret AS (SELECT 1) SELECT * FROM secret)` read a table outside the user's access, and `WITH t AS (SELECT 1) DELETE FROM t` deleted from the real `t`. A name now counts as a CTE only where that CTE is in scope, and a write's target is always a table. This affected the agent's programs and the query editor.
- The query editor and the server's own reads use read-only connections on SQLite, PostgreSQL, MySQL and ClickHouse, as the agent's `query` already did. A write the checks miss, such as a function that writes called from a `SELECT`, is refused by the database.
- A deleted user's id is never given to a new user. SQLite reused the highest user id once it was deleted, so the next user created took over everything keyed on it: the deleted user's chats, uploads, saved queries and audit entries, and any browser still signed in as the deleted user was now signed in as the new one. Existing admin databases are migrated on startup, and ids still referenced anywhere are skipped. Deleting a user also signs them out everywhere at once and removes their saved queries.
- The audit log records every statement the agent runs. It used to record only results the agent's program passed to `exportResult`, one per step, and nothing from a turn that was stopped or failed: a program that ran 50 `INSERT`s and showed a summary was logged once or not at all. The sandbox runtime now records each statement, refused ones included, and the server logs them after every turn.

### Changed
- Quarry is configured by environment variables only, natively (from `.env`) and in Docker alike; `config.yml` is gone, and a leftover one is ignored with a note at startup. The LLM is the provider whose key is set (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY` or `OPENROUTER_API_KEY`) with its default model; `QUARRY_PROVIDER` and `QUARRY_MODEL` choose otherwise. `QUARRY_PROVIDER` decides even when several keys are set: Quarry used to talk to OpenAI whenever `OPENAI_API_KEY` was set. The result limits are `QUARRY_MAX_DISPLAY_ROWS`, `QUARRY_MAX_EXPORT_ROWS` and `QUARRY_LLM_SAMPLE_ROWS`. `QUARRY_API_KEY` is gone: use the provider's own variable. `.env.example` lists every setting.

### Fixed
- Two admins deleting or demoting each other at the same moment can no longer leave no admin: the last-admin check now runs inside the change's transaction.
- A Databricks source saved without a token fails its Test and schema load with "the access token is not set". The server passed the empty token to the connector, which then tries a browser sign-in; the sandbox already refused it.
- The audit log lists a table once when a statement spells it two ways (`Orders` and `orders`).
- The chat list no longer fails to load when a transcript has a line that isn't complete JSON (one being written, or cut off by a crash). That line is skipped.
- A CSV or Excel file that can't be parsed no longer leaves its temporary copy in the chat's folder.
- Editing a pooled Snowflake or Databricks source takes effect at once. Its connection pool used to keep the old settings (credentials, warehouse, scope) until a restart; deleting a source now closes its pool too.
- A BigQuery error in the query editor is shown as the query's error; the request used to fail.
- Excel uploads whose header row has numbers or dates in it (such as a column per year) no longer fail with "expected Python str, got int". Those column names are kept as text.
- `.xls` uploads work: they failed with a parse error because no reader for the old format was installed. Excel files, `.xls` and `.xlsx`, are now read with calamine (`python-calamine`), which replaces `openpyxl`; pandas 2.2 or later is required.
- Saving a SQLite data source without its file path is refused. Such a source used to break every program in every chat.
- Natively, variables already set in the environment win over `.env` (they used to be overwritten).
- Databricks tables cached without their columns (by an older load, before `DESCRIBE` filled what `information_schema` hadn't yet) now get them on first describe; the result is stored.
- The sidebar footer no longer overlaps for admins; the version moved next to the Quarry name. Change password is opened from your name alone (the duplicate key icon is gone), which leaves the name room to show.
- The audit log's user filter takes a name; it used to match only a numeric user ID, so typing a name found nothing.
- The audit log fits its window: long table lists and SQL no longer push the Rows, Status and SQL columns out of view. An expanded entry shows the full SQL and every table.
- The table finder no longer jumps back to its overview when the catalog reloads (a source's status changing, a Test). After an admin's Test it shows the reloaded tables.

### Added
- Change your password from the sidebar footer; admins can set any user's password in the Users panel. Either way the user's other sessions are signed out.
- Query timeout in the Data Sources form (PostgreSQL, MySQL, ClickHouse, Snowflake, BigQuery).
- Resync a schema from the table finder (**↻** in a schema or a table): new and dropped tables and changed columns show up without a restart or an admin's Test. Anyone who can see the schema can resync it; a whole source stays admin-only.

### Documentation
- `docs/`: getting started, configuration, data sources (fields and permissions per kind), users and access, security and privacy, architecture, troubleshooting, contributing. The README is shorter and links there.
- Screenshots and an animated walkthrough in the README and the docs; a favicon for the app and the docs site. `make screenshots` regenerates them from a running instance.

### Removed
- Unused code: the approval flow (never reachable), `/api/subscribe`, `/api/info`, and other dead functions and styles. `make seed` is gone; `make reset` starts over with a fresh first run.

### Deployment
- Faster multi-platform image builds: Jo is installed and the app compiled once, natively, in a build stage; only Python packages and the JRE are installed per platform.
- `make doctor` checks a native setup (Python and its packages, Java, Jo, `sqlite3`, `curl`) and prints the fix for each miss; `make dev` runs it first.
- Vue, Chart.js and markdown-it are pinned in the `Makefile` and downloaded by `make vendor` (and the Docker build); Vue is no longer committed.

## 0.1.0

The first release.

### Data sources
- SQLite, PostgreSQL, MySQL, ClickHouse, BigQuery, Snowflake and Databricks, managed in the **Data Sources** panel with no restart.
- Warehouse-scale catalogs: a scope (`sales, public.orders, !public.salaries`) instead of a table list; metadata is loaded in bulk and cached; names are qualified end to end.
- Snowflake sources can span databases (`DATABASE.SCHEMA`).
- BigQuery sources authenticate with their own service-account key, stored with the source; without one, Application Default Credentials.
- Upload CSV and Excel files (drag and drop) and query them with the rest.

### Agent
- Questions answered by programs that run in a capability sandbox: generated code sees only `SqlCap` and can't import drivers or touch files.
- SQL checked twice: at compile time and by sqlglot before it runs. DDL and tables outside the user's access are refused.
- Discovery tools to search and describe tables in large catalogs.
- Query timeouts, and large results paged in the UI with a full CSV export.

### App
- Table finder: search tables, browse a schema, view a table's columns and preview its rows.
- Charts (bar, line, pie), sortable results, copy as Markdown, several results per answer.
- Saved queries, direct SQL, auto-titled sessions, queued input while the agent works.

### Users and access
- Admin and user roles; per-source access as Full, None or Limited to a scope, with a separate Write flag.
- An audit log of queries. The last admin can't be deleted or demoted.
- Rate limiting on messages.

### Deployment
- A Docker image (`ghcr.io/everdance/quarry`, amd64 and arm64) and `docker-compose.yml`. State lives in one volume at `/data`.
- The first run creates the `admin` account with `ADMIN_PASSWORD` (from `.env`); `config.yml` holds only server and LLM settings.
- `QUARRY_*` environment variables override `config.yml`; a Demo data source on first run (`QUARRY_DEMO=0` skips it); `GET /healthz`.
- The version is shown in the startup banner and the sidebar footer.
