# Getting started

You need an API key for an LLM provider: OpenAI, Anthropic or OpenRouter. Quarry uses whichever provider's key you set. To pick a model, or a provider when several keys are set, see [Configuration](configuration.md#llm-config).

## With Docker

```bash
git clone https://github.com/everdance/quarry.git && cd quarry
cp .env.example .env      # set your LLM key and ADMIN_PASSWORD
docker compose up -d
```

Open <http://localhost:8765> and sign in as `admin` with the `ADMIN_PASSWORD` you chose.

The first run creates the `admin` account, so it won't start without `ADMIN_PASSWORD`. Later runs ignore the variable: to change the password, click your name in the sidebar footer.

Everything Quarry stores lives in the `quarry-data` volume, mounted at `/data`: users, data sources and their credentials, chats, uploads and logs ([what goes where](architecture.md#where-state-lives)). Back up the volume, and keep it private.

### Without the repository

Released images, for amd64 and arm64, are on the GitHub Container Registry. All you need is a `.env` file:

```bash
docker run -d --name quarry -p 8765:8765 -v quarry-data:/data \
  --env-file .env ghcr.io/everdance/quarry:latest
```

Images are tagged `latest`, `X.Y` and `X.Y.Z`. [CHANGELOG.md](https://github.com/everdance/quarry/blob/main/CHANGELOG.md) lists what each release changed.

## Natively

To run Quarry natively, you need:

- Python 3.12 or later;
- Java 17 or later (the Jo compiler runs on the JVM);
- [Jo](https://jo-lang.org) 0.14: `curl -sSf https://jo-lang.org/install.sh | JO_VERSION=0.14.3 sh`;
- `sqlite3` and `curl`.

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env      # set your LLM key and ADMIN_PASSWORD
make dev                  # checks the toolchain, downloads the browser libraries, starts the server
```

`make dev` runs `make doctor` first, which checks Python, the installed packages, Java, Jo, `sqlite3` and `curl`, and prints the fix for anything missing. The browser libraries (Vue, Chart.js, markdown-it) are pinned in the `Makefile` and downloaded once; `make vendor` downloads them again when a pin changes.

Natively, state lives in `data/` and `logs/` in the checkout ([what goes where](architecture.md#where-state-lives)), and a variable you export overrides the same one in `.env`.

## First steps

1. **Ask about the demo data.** The first run adds a **Demo** data source, a small product catalog in SQLite. Try "Which categories have the most products?" or "Chart stock by category". To skip it, set `QUARRY_DEMO=0` before the first run.

2. **Browse tables.** The help panel lists each data source's schemas. Search for a table, open it to see its columns, and preview its first rows.

    ![The table finder: each source with its schemas and table counts](assets/screenshots/home.png)

3. **Add your own database.** As `admin`, open **Data Sources** from the database icon in the sidebar footer. [Data sources](data-sources.md) lists each database's fields and the permissions its account needs.

4. **Add users.** Open the **Users** panel. A new user can read every data source and write to none, until you change their access. See [Users and access](users-and-access.md).

5. **Upload a file.** Drop a CSV or Excel file on the chat. It becomes a table in the chat you can query alongside your databases.

6. **Change data.** With write access, ask the agent to update rows, or to copy rows from one source into another. See [Uploads and changing data](uploads-and-writes.md).
