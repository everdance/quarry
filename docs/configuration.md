# Configuration

Quarry's configuration resides in two places:

| Where | What |
|---|---|
| Environment variables, usually in `.env` | The LLM and its key, the listen address, result limits, the first admin password |
| The app's **Data Sources** and **Users** panels | Data sources, their credentials, users and their access are stored in `admin.db`, effective immediately |

There is no config file: the same variables work natively and in Docker.

## `.env`

Copy `.env.example` to `.env` and fill it in. A minimal `.env`:

```
OPENAI_API_KEY=sk-...
ADMIN_PASSWORD=change-me
```

- Natively, Quarry reads `.env` at startup from the directory it starts in. A variable already set in the environment overrides the same one in `.env`, so `QUARRY_PORT=9000 make dev` uses port 9000 whatever `.env` says.
- In Docker, pass the file with `env_file: .env` in compose (as `docker-compose.yml` does) or with `docker run --env-file .env`. Variables can also go under `environment:` in `docker-compose.yml`. The image doesn't read a `.env` of its own.

Changes take effect when Quarry restarts.

## LLM Config

| Variable | Default | Meaning |
|---|---|---|
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` or `OPENROUTER_API_KEY` | — | Your provider's API key |
| `QUARRY_PROVIDER` | the provider whose key is set | `openai`, `anthropic` or `openrouter` |
| `QUARRY_MODEL` | the provider's default | Model ID, as the provider names it |

One key is all you need: Quarry uses that provider and its default model. For example, for Anthropic:

```
ANTHROPIC_API_KEY=sk-ant-...
QUARRY_MODEL=<an Anthropic model ID>   # optional
```

If more than one key is set, `QUARRY_PROVIDER` decides which service Quarry talks to, and the other keys are ignored. Without `QUARRY_PROVIDER`, OpenAI comes first, then Anthropic, then OpenRouter.

For OpenRouter, `QUARRY_MODEL` is required. Use OpenRouter's model ID, such as `anthropic/…` or `openai/…`.

## Server Config

| Variable | Default | Meaning |
|---|---|---|
| `QUARRY_HOST` | `127.0.0.1` (image: `0.0.0.0`) | Address to listen on |
| `QUARRY_PORT` | `8765` | Port to listen on. In Docker, leave it and change the published port instead (`"9000:8765"`) |
| `QUARRY_MAX_DISPLAY_ROWS` | `200` | Rows shown in a result table. A longer result gets a CSV download |
| `QUARRY_MAX_EXPORT_ROWS` | `0` | Rows written to that CSV (`0` = all) |
| `QUARRY_LLM_SAMPLE_ROWS` | `50` | Rows of a long result sent back to the LLM, with per-column statistics |

## First run

| Variable | Default | Meaning |
|---|---|---|
| `ADMIN_PASSWORD` | — | Password of the `admin` account, created on the first run |
| `QUARRY_DEMO` | `1` | `0` skips adding the Demo data source on the first run |

The account name is always `admin`. The first run stops with an error if `ADMIN_PASSWORD` is empty. Later runs don't read it: to change the password, click your name in the sidebar footer.

Data source credentials don't go in `.env`: they're entered in the **Data Sources** panel and stored in `admin.db`.

## Where state lives

| | Native | Docker |
|---|---|---|
| Users, data sources and credentials, grants, audit log, saved queries, cached schemas | `data/admin.db` | `/data/admin.db` |
| A chat's uploads and exported results | `data/<session id>/` | `/data/<session id>/` |
| Chat transcripts | `logs/sessions/<user>/` | `/data/logs/sessions/<user>/` |
| The Demo data source | `data/demo.db` | `/data/demo.db` |

Set `QUARRY_DATA_DIR` to keep all of it, logs included, under one directory. The image sets it to `/data`.

`admin.db` holds data source passwords, tokens and keys in plain text. Treat it, and any backup of it, like a password file.

## Schema metadata

Quarry keeps each data source's tables, columns, comments and row counts in `admin.db`. When Quarry restarts, it scans PostgreSQL, MySQL, ClickHouse and SQLite sources again. Warehouses (Snowflake, Databricks, BigQuery) are served from the stored schema, because a scan costs warehouse time; they're scanned again only when an admin saves or tests the source, or when someone resyncs a schema.

To pick up tables or columns changed since the last scan, open the schema or a table in the help panel and press **↻** (resync). That reloads the schema and replaces what was stored for it: new tables appear, and dropped ones disappear. Anyone who can see the schema can resync it. To resync a whole source, an admin presses **Test** in **Data Sources**.

The agent can still find a table that isn't cached yet: its discovery tools look it up live.
