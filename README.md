# DB Data Agent

An LLM-powered SQL admin tool built on the [Harpe](https://harpe.dev) / [Jo](https://jo-lang.dev) framework. Connect it to one or more SQL databases and chat with your data — query, visualise, and update rows through a sandboxed AI agent that can only touch the tables you explicitly permit.

## Features

- **Natural-language SQL** — ask questions in plain English; the agent writes and runs the SQL
- **Multi-database** — connect multiple SQLite, PostgreSQL, MySQL, BigQuery, Snowflake, Redshift, SQL Server, ClickHouse, or Databricks sources; the agent receives a separate `SqlCap` per datasource and can query across all of them in one session
- **Capability-based sandbox** — LLM-generated code is compiled against a narrow `SqlCap` interface; it cannot import database drivers, touch the filesystem, or bypass privilege checks
- **Two-layer SQL enforcement** — compile-time (harpe) + runtime AST validation via [sqlglot](https://github.com/tobymao/sqlglot); DDL and cross-table access are blocked before execution
- **Per-user privilege control** — admin panel to manage users and assign read/write access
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

All configuration lives in **`config.yml`** (committed; safe to share). Secrets are referenced as `${ENV_VAR}` or `${ENV_VAR:default}` and resolved from **`.env`** at startup.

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
    name: Local
    dsn: sqlite:///data/local.db

  - id: production
    name: Production DB
    dsn: ${PROD_DB_DSN}
    schema: ${PROD_DB_SCHEMA:public}   # default used if var is unset
```

**`.env`** holds only the secrets that `config.yml` references:

```
ANTHROPIC_API_KEY=sk-ant-...
ADMIN_PASSWORD=changeme
PROD_DB_DSN=postgresql://user:pass@host:5432/db
```

**Supported DSN schemes:**

```
sqlite:///data/local.db                                                   # relative to project root
sqlite:////abs/path/to/db.sqlite                                          # absolute path
postgresql://user:pass@host:5432/db
mysql://user:pass@host:3306/dbname
bigquery://project-id                                                     # dataset in schema field; auth via GOOGLE_APPLICATION_CREDENTIALS or ADC
snowflake://user:pass@account.region/database?warehouse=WAREHOUSE         # schema field = Snowflake schema (e.g. PUBLIC)
redshift://user:pass@host:5439/database                                   # schema field = Redshift schema (default: public)
mssql://user:pass@host:1433/database                                      # schema field = SQL Server schema (default: dbo)
clickhouse://user:pass@host:8123/database                                 # schema field = ClickHouse database name
databricks://token@server_hostname/sql/1.0/warehouses/warehouse_id        # schema field = catalog.schema or schema (e.g. main.default)
```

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
