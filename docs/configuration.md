# Configuration

Quarry reads its settings from three places:

| Where | What |
|---|---|
| `config.yml` | Listen address, the LLM, result limits |
| `.env` (or the environment) | Secrets: the LLM key and `ADMIN_PASSWORD` |
| The app's **Data Sources** and **Users** panels | Data sources, their credentials, users and their access; stored in `admin.db`, effective immediately |

## In Docker

The image includes the repository's `config.yml`, so you don't need to mount one. Configure it with environment variables instead: set them under `environment:` in `docker-compose.yml`, or in `.env`. A `QUARRY_*` variable takes the place of the matching `config.yml` key (see the **Environment override** column below). The image already sets `QUARRY_HOST=0.0.0.0` and `QUARRY_DATA_DIR=/data`.

```yaml
environment:
  QUARRY_PROVIDER: anthropic
  QUARRY_MODEL: <model id>
```

Put the key in `.env` under the provider's own variable (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY` or `OPENROUTER_API_KEY`), or in `QUARRY_API_KEY`. The overrides work the same way outside Docker. Keys without an override (the row limits) keep their defaults; to change them in Docker, mount your own file at `/app/config.yml`.

## `config.yml`

```yaml
server:
  host: 127.0.0.1
  port: 8765

model: gpt-5.6
provider: openai          # anthropic | openai | openrouter
api_key: ${OPENAI_API_KEY}

# Optional (defaults shown)
# max_display_rows: 200
# max_export_rows: 0
# llm_sample_rows: 50
```

| Key | Default | Environment override | Meaning |
|---|---|---|---|
| `server.host` | `127.0.0.1` | `QUARRY_HOST` (image: `0.0.0.0`) | Address to listen on |
| `server.port` | `8765` | `QUARRY_PORT` | Port to listen on |
| `model` | — | `QUARRY_MODEL` | Model ID, as the provider names it |
| `provider` | — | `QUARRY_PROVIDER` | `openai`, `anthropic` or `openrouter` |
| `api_key` | — | `QUARRY_API_KEY` | The provider's key. `${VAR}` is replaced by that environment variable |
| `max_display_rows` | `200` | — | Rows shown in a result table. A longer result gets a CSV download |
| `max_export_rows` | `0` | — | Rows written to that CSV (`0` = all) |
| `llm_sample_rows` | `50` | — | Rows of a long result sent back to the LLM, with per-column statistics |

## The LLM

Set `provider`, `model` and `api_key` together. For Anthropic:

```yaml
model: <an Anthropic model ID>
provider: anthropic
api_key: ${ANTHROPIC_API_KEY}
```

Then put `ANTHROPIC_API_KEY=…` in `.env`.

`provider` decides which service Quarry talks to. The other providers' keys are ignored, even if they're set.

For OpenRouter, `model` is required: use OpenRouter's model ID, e.g. `anthropic/…` or `openai/…`.

## Secrets: `.env`

```
OPENAI_API_KEY=sk-...
ADMIN_PASSWORD=change-me
```

- **`ADMIN_PASSWORD`** is the password of the `admin` account, created on the first run. The account name is always `admin`. The first run stops with an error if the password is empty. Later runs don't read it: change it in the app by clicking your name in the sidebar footer.
- Natively, `.env` is loaded at startup. A variable already set in the environment wins over the same name in `.env`, so `ADMIN_PASSWORD=… jo run agent` works as expected. In Docker, pass the file with `env_file` (compose) or `--env-file`; nothing in the image reads a `.env` of its own.

Data source credentials don't go here. They're entered in the **Data Sources** panel and stored in `admin.db`.

## Where state lives

| | Native | Docker |
|---|---|---|
| Users, data sources and credentials, grants, audit log, saved queries, cached schemas | `data/admin.db` | `/data/admin.db` |
| A chat's uploads and exported results | `data/<session id>/` | `/data/<session id>/` |
| Chat transcripts | `logs/sessions/<user>/` | `/data/logs/sessions/<user>/` |
| The Demo data source | `data/demo.db` | `/data/demo.db` |

`QUARRY_DATA_DIR` moves all of it, logs included, under one directory. The image sets it to `/data`.

`admin.db` holds data source passwords, tokens and keys in plain text. Treat it, and any backup of it, like a password file.

## Other environment variables

| Variable | Default | Meaning |
|---|---|---|
| `QUARRY_DATA_DIR` | `./data` (image: `/data`) | Where state lives, see above |
| `QUARRY_DEMO` | `1` | `0` skips adding the Demo data source on the first run |

## Schema metadata

Quarry keeps each data source's tables, columns, comments and row counts in `admin.db`. On a restart, PostgreSQL, MySQL, ClickHouse and SQLite sources are scanned again. Warehouses (Snowflake, Databricks, BigQuery) are served from the stored schema, because a scan costs warehouse time. They are scanned again only when an admin saves or tests the source, or when someone resyncs a schema.

To pick up tables or columns changed since the last scan, open the schema or a table in the help panel and press **↻** (resync). That reloads the one schema and replaces what was stored for it: new tables appear, dropped ones go. Anyone who can see the schema can resync it. To resync a whole source, an admin presses **Test** in **Data Sources**.

The agent can still find a table that isn't in the cache: its discovery tools look it up live when asked.
