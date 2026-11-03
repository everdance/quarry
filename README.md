# DB Data Agent

An LLM-powered SQL admin tool built on the [Harpe](https://harpe.dev) / [Jo](https://jo-lang.dev) framework. Connect it to one or more SQL databases and chat with your data — query, visualise, and update rows through a sandboxed AI agent that can only touch the tables you explicitly permit.

## Features

- **Natural-language SQL** — ask questions in plain English; the agent writes and runs the SQL
- **Multi-database** — connect multiple SQLite, PostgreSQL, MySQL, BigQuery, Snowflake, Redshift, SQL Server, ClickHouse, or Databricks sources; the agent receives a separate `SqlCap` per datasource and can query across all of them in one session
- **Capability-based sandbox** — LLM-generated code is compiled against a narrow `SqlCap` interface; it cannot import database drivers, touch the filesystem, or bypass privilege checks
- **Two-layer SQL enforcement** — compile-time (harpe) + runtime AST validation via [sqlglot](https://github.com/tobymao/sqlglot); DDL and cross-table access are blocked before execution
- **Per-user privilege control** — admin panel to manage users, assign read/write access, and blacklist specific datasources per user
- **Charts** — bar, line, and pie charts rendered in the data pane alongside query results

## Quick start

```bash
# 1. Install dependencies
pip install -r requirements.txt

# 2. Copy and edit the config files
cp config.yml.example config.yml   # edit model, api_key, datasources
cp .env.example .env               # fill in secrets referenced by config.yml

# 3. Download JS assets, seed the local DB, and start the server
make dev
```

Open `http://localhost:8765` — log in with the admin credentials from `config.yml`.

## Configuration

All configuration lives in **`config.yml`** (committed; safe to share). Only credential fields (`user`, `password`, `token`, `api_key`) use `${ENV_VAR}` placeholders resolved from **`.env`** at startup. Everything else — hosts, ports, database names, schemas — is written directly in `config.yml`.

```yaml
server:
  host: 127.0.0.1
  port: 8765

model: claude-opus-4-6
api_key: ${ANTHROPIC_API_KEY}

admin:
  username: admin
  password: ${ADMIN_PASSWORD}

datasources:
  - id: local
    kind: sqlite
    name: Local
    dsn: sqlite:///data/local.db

  - id: production
    kind: postgres
    name: Production DB
    host: my-postgres-host
    port: 5432
    database: my_database
    user: ${POSTGRES_USER}
    password: ${POSTGRES_PASSWORD}
    schema: public
```

**`.env`** holds only the credentials that `config.yml` references:

```
ANTHROPIC_API_KEY=sk-ant-...
ADMIN_PASSWORD=changeme
POSTGRES_USER=myuser
POSTGRES_PASSWORD=mypassword
```

**Datasource fields by kind:**

| kind | fields |
|------|--------|
| `sqlite` | `dsn` (file path) |
| `postgres` | `host`, `port` (5432), `database`, `user`, `password`, `schema` |
| `mysql` | `host`, `port` (3306), `database`, `user`, `password` |
| `bigquery` | `project`, `schema` (dataset); auth via `GOOGLE_APPLICATION_CREDENTIALS` or ADC |
| `snowflake` | `host` (account), `database`, `warehouse`, `user`, `password`, `schema` |
| `redshift` | `host`, `port` (5439), `database`, `user`, `password`, `schema` |
| `mssql` | `host`, `port` (1433), `database`, `user`, `password`, `schema` |
| `clickhouse` | `host`, `port` (8123), `database`, `user`, `password` |
| `databricks` | `host`, `http_path`, `token`, `schema` |

## Local development

```bash
make seed    # (re)apply data/seed.sql to data/local.db
make reset   # wipe local.db and re-seed from scratch
make vendor  # re-download vendored JS assets (Chart.js, markdown-it)
```

The seed file at `data/seed.sql` contains a sample product catalog schema and test data.

## Requirements

- Python 3.12+ (3.12 required for `sqlite3.connect(autocommit=True)`)
- Jo 0.14 + Harpe
- `pip install -r requirements.txt`
- For PostgreSQL: `psycopg2-binary`
- For MySQL: `mysql-connector-python`
- For BigQuery: `google-cloud-bigquery` + `GOOGLE_APPLICATION_CREDENTIALS` or ADC
- For Snowflake: `snowflake-connector-python`
- For Redshift: `redshift_connector`
- For SQL Server: `pymssql`
- For ClickHouse: `clickhouse-connect`
- For Databricks: `databricks-sql-connector`

All drivers are included in `requirements.txt`.

## License

MIT — see [LICENSE](LICENSE).
