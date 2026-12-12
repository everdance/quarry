# Quarry

Chat with your databases. Ask a question in plain English: Quarry's agent finds the tables, writes and runs the SQL, and answers with a table or a chart. It can only touch the tables you allow.

![Asking Quarry for orders per year: it writes the SQL, runs it on Snowflake, and charts the result](docs/assets/quarry.gif)

## Features

- **Seven kinds of database:** SQLite, PostgreSQL, MySQL, ClickHouse, Snowflake, Databricks and BigQuery. One chat can query several at once.
- **Your own files:** drop a CSV or Excel file into a chat and ask about it on its own or together with your databases.
- **Changes, not just answers:** with write access, have the agent add, update or delete rows, apply values from an uploaded file, or copy data from one source into another, even across kinds of database.
- **Built for warehouses:** a scope per source (`sales, analytics.*, !staging_*`), a cached catalog, and tools the agent uses to search thousands of tables instead of reading them all.
- **A sandbox that's checked by a compiler:** the agent's programs compile against a single database interface, so they can't import, open files or reach the network. Every statement is then parsed and checked against the user's access before it runs.
- **Per-user access:** Full, Limited (patterns) or None per source, with a separate write permission, and an audit log of every statement.
- **Results you can use:** charts, sortable tables, CSV export, saved queries, direct SQL, and a table finder to browse schemas and preview rows.
- **Any of three LLM providers:** OpenAI, Anthropic or OpenRouter.

| Browse every source's tables | Answers with their SQL and data |
|---|---|
| ![The table finder: sources, schemas and table counts](docs/assets/screenshots/home.png) | ![A question answered with a table of the top customers](docs/assets/screenshots/chat-table.png) |
| **Charts from any result** | **Any table's columns and first rows** |
| ![Orders per year as a bar chart](docs/assets/screenshots/chat-chart.png) | ![A Databricks table's columns, with its first rows previewed](docs/assets/screenshots/finder-table.png) |
| **Questions about an uploaded spreadsheet** | **Updates and copies between sources** |
| ![Margins from an uploaded Excel price list, compared with prices in the Demo database](docs/assets/screenshots/chat-upload.png) | ![Updating prices from the uploaded file, then copying the products into a second database](docs/assets/screenshots/chat-write.png) |

## Quick start

```bash
cp .env.example .env      # set your LLM key and ADMIN_PASSWORD
docker compose up -d
```

Open <http://localhost:8765> and sign in as `admin`. A Demo data source is ready to ask about. Add your own in **Data Sources**.

No checkout? Use the released image (amd64 and arm64):

```bash
docker run -d -p 8765:8765 -v quarry-data:/data --env-file .env ghcr.io/everdance/quarry:latest
```

## Documentation

Read it on the docs site, **<https://everdance.github.io/quarry/>**, or in [`docs/`](docs/):

- [Getting started](docs/getting-started.md): Docker, native install, first steps
- [Configuration](docs/configuration.md): the LLM, settings, where state lives
- [Data sources](docs/data-sources.md): each database's fields, scope syntax, the permissions to grant
- [Uploads and changing data](docs/uploads-and-writes.md): CSV and Excel files, updates, copying between sources
- [Users and access](docs/users-and-access.md): roles, grants, the audit log
- [Security and privacy](docs/security.md): the sandbox, the SQL checks, what the LLM provider sees
- [Architecture](docs/architecture.md): how a question becomes an answer
- [Troubleshooting](docs/troubleshooting.md)
- [Contributing](docs/contributing.md): build, tests, layout, releases

What changed in each release: [CHANGELOG.md](CHANGELOG.md).

## Built with

The server and the sandbox are written in [Jo](https://jo-lang.org) on the [Harpe](https://harpe.dev) agent framework and compiled to Python. SQL is parsed and checked with [sqlglot](https://github.com/tobymao/sqlglot).

## License

MIT. See [LICENSE](LICENSE).
