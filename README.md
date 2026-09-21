# DB Data Agent

An LLM-powered SQL admin tool built on the [Harpe](https://harpe.dev) / [Jo](https://jo-lang.dev) framework. Connect it to any SQL database and chat with your data — query, visualise, and update rows through a sandboxed AI agent that can only touch the tables you explicitly permit.

## Features

- **Natural-language SQL** — ask questions in plain English; the agent writes and runs the SQL
- **Capability-based sandbox** — LLM-generated code is compiled against a narrow `SqlCap` interface; it cannot import database drivers, touch the filesystem, or bypass privilege checks
- **Two-layer SQL enforcement** — compile-time (harpe) + runtime AST validation via [sqlglot](https://github.com/tobymao/sqlglot); DDL and cross-table access are blocked before execution
- **Per-user privilege control** — admin panel to manage users and assign read/write access per table
- **Charts** — bar, line, and pie charts rendered in the data pane alongside query results
- **SQLite and PostgreSQL** — switch backends via `DB_DSN` in `.env`

## Quick start

```bash
# 1. Install dependencies
pip install -r requirements.txt

# 2. First-time setup: copies .env, downloads JS assets, seeds the local DB, starts the server
make dev
```

Edit `.env` and add your `ANTHROPIC_API_KEY`, then run `make dev` again.

Open `http://localhost:8765` — log in with the admin credentials from `.env`.

## Configuration

All configuration is via `.env` (copied from `.env.example` on first run):

| Variable | Default | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | — | API key for Claude |
| `DB_DSN` | `sqlite:///data/local.db` | Target database DSN |
| `SA_ADMIN_USERNAME` | `admin` | Bootstrap admin username |
| `SA_ADMIN_PASSWORD` | `admin` | Bootstrap admin password (change after setup) |
| `HOST` | `127.0.0.1` | Server bind address |
| `PORT` | `8765` | Server port |

**Supported DSN schemes:**

```
sqlite:///data/local.db               # relative to project root
sqlite:////abs/path/to/db.sqlite      # absolute path
postgresql://user:pass@host:5432/db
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
  Main.jo             entry point — bootstrap DB, start HTTP server
  Server.jo           HTTP routing, auth middleware, sandbox env setup
  Bootstrap.jo        first-run: create _sa_* tables, seed admin account
  Auth.jo             token registry, bcrypt login, privilege loading
  AdminApi.jo         /admin/* handlers (user + privilege management)
  Privilege.jo        _sa_table_privileges CRUD helpers
  SchemaLoader.jo     introspects target DB at startup; caches table DDL
  DbAdapter.jo        database abstraction interface (? placeholders)
  DbConfig.jo         factory: open(dsn) dispatches to the right adapter
  SqliteDbAdapter.jo  SQLite implementation (sqlite3)
  PostgresDbAdapter.jo  PostgreSQL implementation (psycopg2)

sandbox/
  API.jo              SqlResult, SqlCap interface, runTask entry point
  Runtime.jo          SqlCapImpl — SQL guard + privilege enforcement
  Driver.jo           internal driver interface (fetchSchema, executeSql)
  SqliteDriver.jo     SQLite driver for the sandbox
  PostgresDriver.jo   PostgreSQL driver for the sandbox
  Task.jo             default guest program (replaced each turn by the LLM)

assets/
  index.html          split-pane UI (chat + data pane)
  app.js              chat logic, result rendering, chart controls
  app.css             styles

skills/               agent skill files loaded as context each turn
data/seed.sql         sample schema + test data for local dev
```

### Security model

The LLM only ever sees the `SqlCap` interface — not the database driver, not the filesystem. Guest code is compiled against `API.jo` alone and linked against the trusted `Runtime.jo` at build time. The runtime validates every SQL string via sqlglot before execution, rejecting DDL, disallowed tables, and type mismatches.

The `_sa_` prefix is reserved for app-owned tables (`_sa_users`, `_sa_table_privileges`, `_sa_audit_log`). These are excluded from the LLM's accessible table list and blocked at the SQL guard layer as defence-in-depth.

## Requirements

- Python 3.11+
- Jo 0.13 + Harpe 0.9
- `pip install -r requirements.txt`
- For PostgreSQL: `psycopg2-binary` (included in requirements)

## License

MIT — see [LICENSE](LICENSE).
