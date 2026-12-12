# Troubleshooting

## Starting up

**`Error: No admin password for the first run: set ADMIN_PASSWORD …`**
The first run creates the `admin` account and needs a password. Set `ADMIN_PASSWORD` in `.env`. With Docker, make sure the container gets it through `env_file: .env` in compose or `--env-file .env`.

**`Error: set OPENAI_API_KEY, OPENROUTER_API_KEY, or ANTHROPIC_API_KEY …`**
No LLM key reached the server. Set the key for your provider in `.env`.

**`Note: config.yml is no longer read`**
Quarry is now configured by environment variables only. Move what you changed in `config.yml` into `.env` (`provider` → `QUARRY_PROVIDER`, `model` → `QUARRY_MODEL`, `server.port` → `QUARRY_PORT`; see [Configuration](configuration.md)), then delete the file.

**`Error: Config: QUARRY_PROVIDER is anthropic, but ANTHROPIC_API_KEY is not set`**
`QUARRY_PROVIDER` names a provider whose key is missing. Set that key in `.env`, or remove `QUARRY_PROVIDER` to use the provider whose key is set.

**`Error: Config: … is not a number` or `Error: Config: unknown QUARRY_PROVIDER`**
A variable in `.env` or the environment has a value Quarry can't use. The message names it.

**I can't sign in as `admin`.** `ADMIN_PASSWORD` is only read on the first run; after that, the password is whatever it was last changed to in the app. Another admin can set a new one in the **Users** panel. If there's no other admin, the only way back in is to start over, which deletes all users, data sources and grants: stop Quarry and run `make reset` (or delete `data/admin.db`), or in Docker remove the `quarry-data` volume. Then start it again with the password you want.

**The port is in use.** Natively, set `QUARRY_PORT` in `.env`. With Docker, leave `QUARRY_PORT` alone and change the left side of the port mapping (`"9000:8765"`).

**`jo: command not found`, or Java errors (native).** Run `make doctor`: it says what's missing and how to install it. Jo needs Java 17 or later, and its installer puts `jo` in `~/.local/bin`, which must be on your `PATH`.

**A blank page, or `Vue is not defined` (native).** The browser libraries weren't downloaded. Run `make vendor`.

## Data sources

**A source stays "checking", or shows an error.** Its connection or schema load failed. The panel shows the driver's message. Fix the setting and press **Test**. The help panel hides sources that aren't connected.

**MySQL: "Can't connect to local MySQL server through socket".** Use `127.0.0.1` instead of `localhost` as the host.

**ClickHouse: SSL or connection errors.** Port 8123 is plain HTTP; 8443 and 443 use HTTPS. Match the port to your server: ClickHouse Cloud uses 8443.

**Snowflake: "Name the database in each Snowflake scope entry".** Snowflake entries are `DATABASE.SCHEMA`, e.g. `SNOWFLAKE_SAMPLE_DATA.TPCH_SF1`.

**Snowflake: a PAT is rejected, or "network policy is required".** By default, Snowflake accepts a programmatic access token only from a user under a network policy. Attach a policy that allows Quarry's address. See [Data sources](data-sources.md#snowflake).

**Snowflake: tables are missing, or "object does not exist or not authorized".** Quarry uses the user's default role. Check that role's grants, or change it with `ALTER USER … SET DEFAULT_ROLE`.

**Databricks: the first query is very slow.** The SQL warehouse was stopped and is starting. Later queries are fast until it stops again.

**BigQuery: "Access Denied" or "User does not have bigquery.jobs.create".** The service account needs **BigQuery Job User** on the billing project, as well as **BigQuery Data Viewer** on the datasets.

**BigQuery works in the table finder but not in chat.** The source has no key, and the server found credentials through `GOOGLE_APPLICATION_CREDENTIALS`, which the sandbox doesn't see. Paste the service-account key into the source instead.

**New tables or columns don't appear, or a dropped table is still listed.** Schemas are cached, and warehouse schemas (Snowflake, Databricks, BigQuery) aren't rescanned on a restart. In the help panel, open the schema or the table and press **↻** to resync it. Admins can also press **Test** on the source. The agent can still describe a new table by name in the meantime.

**SQLite in Docker: "unable to open database file".** The path is inside the container. Mount the file (`-v ./shop.db:/sources/shop.db`) and use `/sources/shop.db`.

## Chat

**"Access denied: tables outside your access on this data source".** The table is outside the source's scope or the user's grant. An admin can widen the source's scope in **Data Sources**, or the user's grant in **Users**.

**"Write access denied".** The user has no **Write** permission on that source. See [Users and access](users-and-access.md).

**"rate_limit_exceeded".** Each user is limited to 20 messages, direct queries and uploads a minute, combined. Wait a moment and try again.

**A long result shows only 200 rows.** That's the display limit (`QUARRY_MAX_DISPLAY_ROWS`). Download the CSV from the result for the full set.

## Logs

- **Server output:** the terminal natively, or `docker compose logs quarry`.
- **Chat transcripts:** `logs/sessions/<user>/`, or `/data/logs/sessions/<user>/` in Docker. They include the programs the agent ran and their output.
