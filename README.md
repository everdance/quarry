# DB Data Agent

An LLM-powered SQL admin tool built on the [Harpe](https://harpe.dev) / [Jo](https://jo-lang.dev) framework. Connect it to one or more SQL databases and chat with your data — query, visualise, and update rows through a sandboxed AI agent that can only touch the tables you explicitly permit.

## Features

- **Natural-language SQL** — ask questions in plain English; the agent writes and runs the SQL
- **Multi-database** — connect multiple SQLite, PostgreSQL, MySQL, or BigQuery sources; the agent receives a separate `SqlCap` per datasource and can query across all of them in one session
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
sqlite:///data/local.db               # relative to project root
sqlite:////abs/path/to/db.sqlite      # absolute path
postgresql://user:pass@host:5432/db
mysql://user:pass@host:3306/dbname
bigquery://project-id              # dataset in the schema field; auth via GOOGLE_APPLICATION_CREDENTIALS
```

## Local development

```bash
make seed    # (re)apply data/seed.sql to data/local.db
make reset   # wipe local.db and re-seed from scratch
make vendor  # re-download vendored JS assets (Chart.js, markdown-it)
```

The seed file at `data/seed.sql` contains a sample product catalog schema and test data.

## Architecture

```
src/
  Main.jo         entry point — load config, bootstrap DB, start HTTP server
  Config.jo       load config.yml; ${VAR:default} interpolation from env
  Server.jo       HTTP routing, auth middleware, sandbox env setup
  Bootstrap.jo    first-run: create _sa_* tables, seed admin account
  Auth.jo         token registry, bcrypt login, privilege loading
  AdminApi.jo     /admin/* handlers (user management)
  Session.jo      session lifecycle and turn execution
  DbAdapter.jo    database abstraction interface
  DbConfig.jo     factory: open(dsn) dispatches to the right adapter
  SqliteDb.jo     SQLite DbAdapter implementation
  PostgresDb.jo   PostgreSQL DbAdapter implementation
  MysqlDb.jo      MySQL DbAdapter implementation
  BigqueryDb.jo   BigQuery DbAdapter implementation

sandbox/
  API.jo             SqlValue, SqlResult, SqlCap interface, runTask entry point
  runtime/
    Runtime.jo       builds Map[String, SqlCap] from HARPE_DATASOURCES env; SQL guard
    Driver.jo        internal driver interface (fetchSchema, executeSql)
    SqliteDriver.jo  SQLite sandbox driver
    PostgresDriver.jo PostgreSQL sandbox driver
    MySqlDriver.jo   MySQL sandbox driver
    BigqueryDriver.jo BigQuery sandbox driver
  Task.jo            default guest program (replaced each turn by the LLM)

assets/
  index.html      split-pane UI (chat + data pane)
  app.js          chat logic, result rendering, chart controls
  app.css         styles

config.yml        application configuration (committed)
.env              secrets — api keys, passwords, DSNs (gitignored)
skills/           agent skill files loaded as context each turn
data/seed.sql     sample schema + test data for local dev
```

### Security model

The LLM only ever sees `SqlCap` interfaces — not database drivers, not the filesystem. Guest code is compiled against `API.jo` alone and linked against the trusted `Runtime.jo` at build time. Each configured datasource gets its own `SqlCap` instance scoped to that datasource's tables and the user's privileges; the agent accesses them via a `Map[String, SqlCap]` keyed by datasource ID.

The runtime validates every SQL string via sqlglot before execution, rejecting DDL, disallowed tables, and statement type mismatches.

The `_sa_` prefix is reserved for app-owned tables (`_sa_users`, `_sa_audit_log`). These are excluded from the LLM's accessible table list and blocked at the SQL guard layer as defence-in-depth.

## Requirements

- Python 3.12+ (3.12 required for `sqlite3.connect(autocommit=True)`)
- Jo 0.14 + Harpe
- `pip install -r requirements.txt`
- For PostgreSQL: `psycopg2-binary` (included in requirements)
- For MySQL: `mysql-connector-python` (included in requirements)
- For BigQuery: `google-cloud-bigquery` (included in requirements) + `GOOGLE_APPLICATION_CREDENTIALS` or ADC

## License

MIT — see [LICENSE](LICENSE).
