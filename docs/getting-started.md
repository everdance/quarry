# Getting started

You need an API key for an LLM provider: OpenAI, Anthropic or OpenRouter. Quarry is set up for OpenAI by default. To use another provider, see [Configuration](configuration.md#the-llm).

## With Docker

```bash
git clone https://github.com/everdance/quarry.git && cd quarry
cp .env.example .env      # set OPENAI_API_KEY and ADMIN_PASSWORD
docker compose up -d
```

Open <http://localhost:8765> and sign in as `admin` with the `ADMIN_PASSWORD` you chose.

The first run creates the `admin` account. It won't start without `ADMIN_PASSWORD`. Later runs ignore the variable: change the password in the app by clicking your name in the sidebar footer.

Everything Quarry stores lives in the `quarry-data` volume, mounted at `/data`. That covers users, data sources and their credentials, chat sessions, uploads and logs. Back up that volume, and keep it private.

### Without the repository

Released images for amd64 and arm64 are on GHCR. You only need a `.env` file:

```bash
docker run -d --name quarry -p 8765:8765 -v quarry-data:/data \
  --env-file .env ghcr.io/everdance/quarry:latest
```

Tags: `latest`, `X.Y` and `X.Y.Z`. [CHANGELOG.md](https://github.com/everdance/quarry/blob/main/CHANGELOG.md) lists what each release changed.

## Natively

For working on Quarry, or running it without Docker. You need:

- Python 3.12 or later;
- Java 17 or later (the Jo compiler runs on the JVM);
- [Jo](https://jo-lang.org) 0.14: `curl -sSf https://jo-lang.org/install.sh | JO_VERSION=0.14.3 sh`;
- `sqlite3` and `curl`.

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env      # set OPENAI_API_KEY and ADMIN_PASSWORD
make dev                  # checks the toolchain, downloads the browser libraries, starts the server
```

`make dev` runs `make doctor` first. It checks Python, the installed packages, Java, Jo, `sqlite3` and `curl`, and prints the fix for anything missing. The browser libraries (Vue, Chart.js, markdown-it) are pinned in the `Makefile` and downloaded once; `make vendor` fetches them again only when a pin changes.

Natively, state lives in `data/` and `logs/` inside the checkout. A variable you export wins over the same one in `.env`.

## First steps

1. **Ask about the demo data.** A **Demo** data source, a small product catalog in SQLite, is added on the first run. Try "Which categories have the most products?" or "Chart stock by category". Set `QUARRY_DEMO=0` before the first run to skip it.

2. **Browse tables.** The help panel lists each data source's schemas. Search for a table, open it to see its columns, and preview its first rows.

    ![The table finder: each source with its schemas and table counts](assets/screenshots/home.png)

3. **Add your own database.** As `admin`, open **Data Sources** from the database icon in the sidebar footer. See [Data sources](data-sources.md) for each kind's fields and the permissions its account needs.

4. **Add users.** Open the **Users** panel. A new user can read every data source but write to none until you say otherwise. See [Users and access](users-and-access.md).

5. **Upload a file.** Drop a CSV or Excel file on the chat, or paste one. It becomes a table you can query with the rest, for that chat only.

6. **Change data.** With write access, ask the agent to update rows, or to copy rows from one source into another. See [Uploads and changing data](uploads-and-writes.md).

## Checking it's up

`GET /healthz` answers `{"ok": true, "version": "…"}` once the server is listening. The Docker image uses it as its health check. It doesn't check your data sources: their status shows in the **Data Sources** panel and the help panel.
