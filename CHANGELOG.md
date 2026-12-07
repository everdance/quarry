# Changelog

The release workflow uses the section for a tag's version as that release's notes. Add an entry under **Unreleased** as you go; at release time, rename it to the new version and bump `VERSION`.

## Unreleased

### Documentation
- `docs/`: getting started, configuration, data sources (fields and permissions per kind), users and access, security and privacy, architecture, troubleshooting, contributing. The README is shorter and links there.

### Deployment
- Faster multi-platform image builds: Jo is installed and the app compiled once, natively, in a build stage; only Python packages and the JRE are installed per platform.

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
