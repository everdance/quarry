# Troubleshooting

## Starting up

**`Error: No admin password for the first run: set ADMIN_PASSWORD …`**
The first run creates the `admin` account and needs a password. Set `ADMIN_PASSWORD` in `.env`. With Docker, make sure the container gets it through `env_file: .env` in compose or `--env-file .env`.

**`Error: set OPENAI_API_KEY, OPENROUTER_API_KEY, or ANTHROPIC_API_KEY …`**
No LLM key reached the server. Set the key for your provider in `.env`.

**Quarry uses the wrong provider.** The provider is chosen by which key variable is set, and OpenAI's is checked first. Remove the keys you don't use from `.env`. See [Configuration](configuration.md#the-llm).

**A variable I exported is ignored (native).** `.env` replaces variables of the same name at startup. Change it in `.env`.

**`Config: config.yml not found`** Restore it with `git checkout config.yml`.

**I can't sign in as `admin`.** The password is only read on the first run. If `admin.db` already existed, the account has the password from that first run. To start over (this deletes all users, data sources and chats), stop Quarry and remove `data/admin.db`, or the `quarry-data` volume in Docker. Then start it with the password you want.

**The port is in use.** Set `QUARRY_PORT`, or `server.port` in `config.yml`. With Docker, change the left side of the port mapping instead (`"9000:8765"`).

**`jo: command not found`, or Java errors (native).** Install Java 17 and Jo 0.14 ([Getting started](getting-started.md#natively)), and make sure `~/.local/bin` is on your `PATH`.

## Data sources

**A source stays "checking", or shows an error.** Its connection or schema load failed. The panel shows the driver's message. Fix the setting and press **Test**. The help panel hides sources that aren't connected.

**MySQL: "Can't connect to local MySQL server through socket".** Use `127.0.0.1` instead of `localhost` as the host.

**ClickHouse: SSL or connection errors.** Port 8123 is plain HTTP, and 8443 or 443 use HTTPS. Match the port to your server: ClickHouse Cloud uses 8443.

**Snowflake: "Name the database in each Snowflake scope entry".** Snowflake entries are `DATABASE.SCHEMA`, e.g. `SNOWFLAKE_SAMPLE_DATA.TPCH_SF1`.

**Snowflake: a PAT is rejected,** or "network policy is required". By default, Snowflake accepts a programmatic access token only from a user under a network policy. Attach a policy that allows Quarry's address. See [Data sources](data-sources.md#snowflake).

**Snowflake: tables are missing, or "object does not exist or not authorized".** Quarry uses the user's default role. Check that role's grants, or change it with `ALTER USER … SET DEFAULT_ROLE`.

**Databricks: the first query is very slow.** The SQL warehouse was stopped and is starting. Later queries are fast until it stops again.

**BigQuery: "Access Denied" or "User does not have bigquery.jobs.create".** The service account needs **BigQuery Job User** on the billing project, as well as **Data Viewer** on the datasets.

**BigQuery works in the table finder but not in chat.** The source has no key, and the server found credentials the sandbox can't: `GOOGLE_APPLICATION_CREDENTIALS`. Paste the service-account key into the source instead.

**New tables don't appear (warehouses).** Snowflake, Databricks and BigQuery schemas are cached. Press **Test** on the source to reload them. The agent can still describe a new table by name in the meantime.

**SQLite in Docker: "unable to open database file".** The path is inside the container. Mount the file (`-v ./shop.db:/sources/shop.db`) and use `/sources/shop.db`.

## Chat

**"Access denied: tables outside your access on this data source".** The table is outside the source's scope or the user's grant. An admin can widen the source's scope in **Data Sources**, or the user's grant in **Users**.

**"Write access denied".** The user has no **Write** permission on that source. See [Users and access](users-and-access.md).

**"rate_limit_exceeded".** Each user is limited to 20 messages, direct queries and uploads a minute. Wait a moment.

**A long result shows only 200 rows.** That's the display limit (`max_display_rows`). Download the CSV from the result for the full set.

## Logs

- **Server output:** the terminal natively, or `docker compose logs quarry`.
- **Chat transcripts:** `logs/sessions/<user>/`, or `/data/logs/sessions/<user>/` in Docker. They include the programs the agent ran and their output.
