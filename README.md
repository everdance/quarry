# Quarry

Quarry is an LLM-powered data agent built on the [Harpe](https://harpe.dev) / [Jo](https://jo-lang.dev) framework. Connect it to one or more data sources and chat with your data — query, visualise, and update rows through a sandboxed AI agent that can only touch the tables you explicitly permit.

## Features

- **Natural-language SQL** — ask questions in plain English; the agent writes and runs the SQL
- **Multi-database** — connect SQLite, PostgreSQL, MySQL, BigQuery, Snowflake, ClickHouse, or Databricks; the agent can query across all of them in one session
- **Capability-based sandbox** — LLM-generated code is compiled against a narrow `SqlCap` interface; it cannot import database drivers, touch the filesystem, or bypass privilege checks
- **Two-layer SQL enforcement** — compile-time (harpe) + runtime AST validation via [sqlglot](https://github.com/tobymao/sqlglot); DDL and cross-table access are blocked before execution
- **Per-user privilege control** — admin panel to manage users, assign read/write access, and restrict datasource access per user
- **Charts** — bar, line, and pie charts rendered alongside query results

## Quick Start

### Docker

```bash
cp .env.example .env      # set OPENAI_API_KEY and ADMIN_PASSWORD
docker compose up -d
```

Open `http://localhost:8765` and log in as `admin` with your `ADMIN_PASSWORD`. A **Demo** data source (a small product catalog) is added on first run; set `QUARRY_DEMO=0` to skip it. Everything Quarry stores (users, data sources, sessions, logs) lives in the `quarry-data` volume, mounted at `/data`.

Settings that override `config.yml`, as environment variables:

| Variable | Default in the image | |
|---|---|---|
| `QUARRY_DATA_DIR` | `/data` | Where state lives (natively: `./data` and `./logs`) |
| `QUARRY_HOST`, `QUARRY_PORT` | `0.0.0.0`, `8765` | Listen address |
| `QUARRY_PROVIDER`, `QUARRY_MODEL`, `QUARRY_API_KEY` | from `config.yml` | LLM provider, model and key |
| `QUARRY_DEMO` | `1` | `0` skips the demo data source |

The first run refuses to start without `ADMIN_PASSWORD`. `GET /healthz` answers when the server is up, with the running version.

Released images (amd64 and arm64) are on GHCR, so you can skip the build:

```bash
docker run -d -p 8765:8765 -v quarry-data:/data --env-file .env ghcr.io/everdance/quarry:latest
```

Tags: `latest`, `X.Y` and `X.Y.Z`. See [CHANGELOG.md](CHANGELOG.md) for what each release changed.

### Native

```bash
# 1. Install dependencies
pip install -r requirements.txt

# 2. Set up secrets and config
cp .env.example .env   # fill in your LLM API key and ADMIN_PASSWORD
# edit config.yml if needed: model, provider, api_key

# 3. Download JS assets, seed the local DB, and start the server
make dev
```

Open `http://localhost:8765`, log in as `admin` with your `ADMIN_PASSWORD`, then add your databases from the **Data Sources** panel.

## Configuration

Configuration is split in three:

- **`config.yml`**: server settings and the LLM. Only `api_key` uses a `${ENV_VAR}` placeholder, resolved from **`.env`** at startup.
- **`.env`**: the LLM key and `ADMIN_PASSWORD`. The first run creates the `admin` account with that password; later runs don't read it (change passwords in the **Users** panel).
- **Data sources** are managed in the app, not in `config.yml`. Sign in as an admin and open the **Data Sources** panel (database icon in the sidebar footer). They are stored in `data/admin.db` and take effect immediately, with no restart.

### `config.yml`

```yaml
server:
  host: 127.0.0.1
  port: 8765

model: gpt-5.6
provider: openai          # anthropic | openai | openrouter
api_key: ${OPENAI_API_KEY}

# Optional tuning (defaults shown)
# max_display_rows: 200   # rows shown in the UI table; larger results get a CSV download link
# max_export_rows: 0      # rows written to the CSV export; 0 = unlimited
# llm_sample_rows: 50     # sample rows sent to the LLM when a result is truncated
```

| Key | Default | Notes |
|-----|---------|-------|
| `server.host` / `server.port` | `127.0.0.1` / `8765` | Address the web UI listens on |
| `model` | — | Model ID for the chosen provider |
| `provider` | — | `anthropic`, `openai`, or `openrouter` |
| `api_key` | — | API key for the provider, usually `${...}` from `.env` |
| `max_display_rows` | `200` | Max rows rendered in the result table |
| `max_export_rows` | `0` | Max rows in the CSV export (`0` = unlimited) |
| `llm_sample_rows` | `50` | Rows fed back to the LLM for truncated results (plus per-column stats) |

**`.env`** holds the secrets:

```
OPENAI_API_KEY=sk-...
ADMIN_PASSWORD=changeme
```

### Data sources

Add, edit, and remove data sources from the **Data Sources** panel. The form shows only the fields that apply to the chosen kind:

| Kind | Fields |
|------|--------|
| `sqlite` | File path (relative paths resolve against the app directory) |
| `postgres` | Host, port (5432), username, password, database, schema |
| `mysql` | Host, port (3306), username, password, database, schema |
| `bigquery` | Project ID (billing), service-account key (JSON), datasets (`dataset` or `project.dataset`) |
| `snowflake` | Account identifier, username, password (or a programmatic access token), warehouse, schemas as `DATABASE.SCHEMA` (the first is the default; several databases allowed) |
| `clickhouse` | Host, port (8123), username, password, database, schema |
| `databricks` | Host, token, schema, HTTP path |

Data source credentials are entered in the UI and stored in `data/admin.db`, so keep that file private. When editing a data source, leave the password (or key) blank to keep the existing one.

**BigQuery** authenticates with the service-account key pasted into the form: it needs BigQuery Job User on the project and Data Viewer on the datasets (Data Editor to write). Each source has its own key. Without one, the source falls back to Application Default Credentials: on a laptop, `gcloud auth application-default login`; on Google Cloud, the instance's service account. `GOOGLE_APPLICATION_CREDENTIALS` isn't used: agent queries run in a sandbox that doesn't see the server's environment.

Per-user access is controlled from the **Users** panel. There are two roles: `admin` (manages users and data sources, full access with write everywhere) and `user`. A user's access is set per data source: **Full**, **None**, or **Limited** to patterns in the source's Scope syntax (e.g. `sales, public.orders, !public.salaries`), with a separate **Write** checkbox. A user without a grant on a source can read all of it but not write. Changes apply on the user's next request.

## Local Development

```bash
make seed    # (re)apply data/seed.sql to data/local.db
make reset   # wipe local.db and re-seed from scratch
make vendor  # re-download vendored JS assets (Chart.js, markdown-it)
```

### Releasing

1. Rename the **Unreleased** section of `CHANGELOG.md` to the new version and set `VERSION` to match. Merge that to `main`.
2. Tag and push: `git tag v0.2.0 && git push origin v0.2.0`.

The Release workflow checks that the tag, `VERSION` and `CHANGELOG.md` agree, builds the image, smoke-tests it, pushes it for amd64 and arm64, and creates a GitHub Release with that version's changelog section as its notes. A tag with a suffix (`v0.2.0-rc.1`) makes a pre-release and doesn't move `latest`.

## Why Harpe + Jo?

The agent generates and executes arbitrary Jo programs (`Guest.jo`) at runtime. Safely sandboxing LLM-generated code in Python is notoriously hard — `RestrictedPython` is fragile, and `import os`, `exec()`, and attribute tricks offer many escape vectors. Real isolation typically requires Docker or subprocess overhead.

In Jo/Harpe, sandboxing is a compile-time guarantee. If `sqlite3` isn't passed in as a capability, guest code won't compile — there is no import mechanism to abuse. The `SqlCap` interface is the only surface the LLM-generated code can see; the type system enforces it. Runtime AST validation via sqlglot then acts as a second enforcement layer on top.

**When SQL-only would be simpler:** if the use case is straightforward retrieval from a single datasource, the LLM can produce a SQL string that `DB.validateQuery` validates and executes directly — no sandbox needed. The Jo/sandbox architecture pays off specifically when the LLM needs to run multi-step programs (loop, transform, cross-source join, chart) in a regulated or high-trust environment.

## Requirements

- Python 3.12+
- Jo 0.14 + Harpe
- `pip install -r requirements.txt`

All DB drivers are bundled in `requirements.txt` (`psycopg2-binary`, `mysql-connector-python`, `google-cloud-bigquery`, `snowflake-connector-python`, `clickhouse-connect`, `databricks-sql-connector`). To run the tests, install `requirements-dev.txt` instead: it adds `fakesnow`, which stands in for Snowflake (and, through its DuckDB, for a Databricks warehouse) in the integration tests.

## License

MIT — see [LICENSE](LICENSE).
