# Contributing

## Setup

Follow [Getting started → Natively](getting-started.md#natively), but install the development requirements, which the tests need:

```bash
pip install -r requirements-dev.txt   # requirements.txt + fakesnow
```

## Build

```bash
jo build agent                              # the server
jo build --spec sandbox/jo.toml runtime     # the sandbox runtime
jo build --spec sandbox/jo.toml guest       # the guest template runCode compiles against
jo start                                    # build the guest template and start the server
```

### Browser libraries

Vue, Chart.js and markdown-it aren't committed; their versions are pinned at the top of the `Makefile`. To upgrade one, change its `*_VERSION` there. The next `make vendor` or `make dev` downloads it, and so does the Docker build.

## Tests

| Command | Covers | Needs |
|---|---|---|
| `jo exec unit` | Server logic: names, rate limiter, uploads | Nothing |
| `jo exec test-sandbox` | The SQL checks and scope rules (`sql/`), and the source settings the sandbox reads | Nothing |
| `jo exec test-integration` | Adapters, catalog, access, auth, bootstrap, configuration | SQLite always; other databases when configured |
| `jo exec test-sandbox-integration` | The sandbox drivers against real databases | Same |

Integration tests run against SQLite, plus **fakesnow** for Snowflake and a DuckDB-backed fake for Databricks. Real databases are skipped unless their variables are set, and each skipped suite prints `skipped — set _DA_TEST_…`.

| Database | Variables |
|---|---|
| PostgreSQL | `_DA_TEST_PG_HOST`, `_PORT`, `_USER`, `_PASSWORD`, `_DATABASE`, `_SCHEMA` |
| MySQL | `_DA_TEST_MY_HOST`, `_PORT`, `_USER`, `_PASSWORD`, `_DATABASE` |
| ClickHouse | `_DA_TEST_CH_HOST`, `_PORT`, `_USER`, `_PASSWORD`, `_DATABASE` |
| BigQuery | `_DA_TEST_BQ_PROJECT`, `_DATASET`, `_KEY` (service-account key JSON) |
| Snowflake (real account) | `_DA_TEST_SF_ACCOUNT`, `_USER`, `_PASSWORD`, `_DATABASE`, `_WAREHOUSE`, `_SCHEMA` |
| Databricks (real workspace) | `_DA_TEST_DB_HOST`, `_HTTP_PATH`, `_TOKEN`, `_SCHEMA` |

The tests create uniquely named tables and drop them when they finish.

CI (`.github/workflows/ci.yml`) runs PostgreSQL, MySQL and ClickHouse in service containers and fails if their suites were skipped. It runs BigQuery when the `BQ_TEST_*` repository secrets are set. It also builds the Docker image and smoke-tests it.

## Layout

```
src/                 the server (Jo)
  Server.jo          routes
  Session*.jo        chats and the agent loop
  Access.jo          who may see and write what
  Catalog.jo         schema search and describe
  AdminApi.jo        users, grants, data sources
  db/                one adapter per kind of database, plus the schema cache
sql/                 shared by the server and the sandbox: the SQL checks,
                     connecting to each database, the source settings
                     handed to the sandbox
sandbox/
  API.jo             the interface generated programs compile against
  Task.jo            the guest template
  runtime/           the drivers and the runtime that runs them (trusted)
  tests/             sandbox tests
assets/              the web app (Vue 3, no build step)
AGENT.md, skills/    what the LLM is told, and the notes it can read
tests/unit/, tests/integration/
data/seed.sql        the Demo data source
docs/                this documentation
```

[Architecture](architecture.md) explains how the pieces fit together.

## Adding a kind of database

A new kind of database touches both sides of the sandbox:

1. **Connecting** (`sql/Connect.jo`): a function that opens a connection from plain values, read-only where the database has a session switch for it, with the query timeout. Both sides below call it.
2. **Server adapter** (`src/db/<Kind>Db.jo`): implement `DbAdapter` (query, schema loading, namespaces, ping). Then add the kind to `supportedKinds`, `DB.connect` and the name model in `src/db/DbAdapter.jo`: how many levels its names have, and its default namespace.
3. **Sandbox driver** (`sandbox/runtime/<Kind>Driver.jo`): implement `Driver` and wire it into `Runtime.jo`.
4. **Form** (`assets/components/DatasourcesModal.js`): which fields the kind shows.
5. **Tests:** add the kind to the adapter and driver contract tests (`tests/integration/AdapterContractTest.jo`, `sandbox/tests/integration/DriverContractTest.jo`), with a local fake if there's one.
6. **Docs:** a section in [Data sources](data-sources.md), including the permissions its account needs.

## Documentation

The docs are Markdown in `docs/`: GitHub renders them, and `.github/workflows/docs.yml` builds them into the GitHub Pages site with MkDocs Material. A PR that touches them gets a strict build, which fails on a broken link or anchor. To preview:

```bash
pip install "mkdocs-material==9.8.*"
mkdocs serve        # http://127.0.0.1:8000
```

A new page also goes in `nav:` in `mkdocs.yml`. Link to files outside `docs/` with their GitHub URL.

### Screenshots and the GIF

`make screenshots` (`scripts/screenshots.py`) drives a **running** Quarry with Playwright. It writes `docs/assets/screenshots/*.png` and the README's `docs/assets/quarry.gif`:

```bash
pip install -r requirements-dev.txt
python -m playwright install chromium     # once; ffmpeg is needed for the GIF
QUARRY_SHOT_USER=… QUARRY_SHOT_PASSWORD=… make screenshots
```

- **The login must be an admin,** for the Data Sources, Users and audit log panels. Use an account made for screenshots: the audit log shot is filtered to it, and skipped if any other user's queries would show. Set `QUARRY_URL` for an instance other than `http://127.0.0.1:8765`.
- **Everything that login can see may end up in published images.** Use an instance with public data only, such as the Snowflake, Databricks and ClickHouse samples. Hosts and account IDs are blurred; names, tables and results aren't.
- **It asks its questions live,** so look at the images before committing them. It deletes the chats it creates.
- `--only NAME …` retakes some shots, `--no-gif` skips the GIF, and `--gif-only` takes only the GIF.
- **`chat-upload` and `chat-write` change data,** so they're taken only with `QUARRY_SHOT_WRITE=1`. Run them on a throwaway instance (`QUARRY_DATA_DIR` set to an empty folder) that has the Demo source and a SQLite source with id `warehouse`, made from the fixture:

    ```bash
    sqlite3 /tmp/warehouse.db < scripts/fixtures/warehouse.sql   # then add it in Data Sources
    QUARRY_SHOT_WRITE=1 QUARRY_SHOT_SEARCH=product QUARRY_SHOT_USER=admin QUARRY_SHOT_PASSWORD=… \
      python scripts/screenshots.py --only chat-upload chat-write --no-gif
    ```

    They upload `scripts/fixtures/supplier_prices_2027.xlsx`, update the Demo prices from it, and copy the Demo products into Warehouse.

## Plans

Planned work lives in [MILESTONES.md](https://github.com/everdance/quarry/blob/main/MILESTONES.md): what each milestone is for, the decisions made, and what was verified. Add new plans there as a milestone.

## Releasing

1. In `CHANGELOG.md`, rename **Unreleased** to the new version, and set `VERSION` to match. Merge that to `main`.
2. Tag and push: `git tag v0.2.0 && git push origin v0.2.0`.

The Release workflow (`.github/workflows/release.yml`):

1. checks that the tag, `VERSION` and `CHANGELOG.md` agree;
2. builds the image and smoke-tests it;
3. pushes it to `ghcr.io/everdance/quarry` for amd64 and arm64;
4. creates a GitHub Release, with that version's changelog section as its notes.

A tag with a suffix (`v0.2.0-rc.1`) makes a pre-release and doesn't move `latest`.
