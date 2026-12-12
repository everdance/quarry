# Security and privacy

Quarry lets an LLM write programs that run against your databases. This page covers what those programs can and can't do, what's checked, and what leaves your machine.

## What the agent's code can do

The agent answers by writing a short program in [Jo](https://jo-lang.org). Quarry compiles it against one small interface and runs it. For each data source the user may access, the interface gives the program a `SqlCap` with three operations:

| Operation | Does |
|---|---|
| `query(sql)` | Runs one `SELECT` |
| `mutate(sql)` | Runs one `INSERT`, `UPDATE` or `DELETE`, only if the user has write access |
| `exportResult(result, sql)` | Shows a result in the data pane |

The program has nothing else to reach for: no imports, no file or network access, no database drivers or connection details. Code that tries to use anything outside the interface doesn't compile, so it never runs. This is the compiler's guarantee, not a filter on the generated text.

The program runs in a separate process, alongside Quarry's trusted runtime, which holds the connections. That process's environment has only `PATH` and the session's settings: the server's own variables, such as your LLM key, aren't there. The settings include the connection details of the sources the user may access, because the runtime needs them. The generated code has no way to read them.

The process isn't an OS-level sandbox such as a container or seccomp: the boundary is the compiler. Running Quarry in its Docker image adds a container around everything.

## What's checked before SQL runs

Every statement from the agent goes through these checks, inside the trusted runtime, before it reaches the database:

1. It must parse ([sqlglot](https://github.com/tobymao/sqlglot), in the source's own dialect).
2. The statement must match the operation. `query` takes only a read: a `SELECT`, a `UNION` or other set query, or a `WITH … SELECT`. `mutate` takes only `INSERT`, `UPDATE` or `DELETE`.
3. Statements that change the schema or the session are refused anywhere in the statement, for both operations. These include `CREATE`, `DROP`, `ALTER`, `TRUNCATE`, `MERGE`, `COPY`, `SET`, `USE`, `PRAGMA`, `ATTACH`, `GRANT`, transaction control and `SELECT … INTO`. A `query` that changes data inside a CTE, such as `WITH d AS (DELETE … RETURNING *) SELECT …`, is refused too.
4. Every table it touches is found, including in subqueries, CTEs and `UNION`s. Each is resolved to its full name and must be inside what the user may access: the source's scope, narrowed by their grant. Names resolve as the database resolves them: a bare `pg_…` name on PostgreSQL is in `pg_catalog`, outside any scope that doesn't name it. A name counts as a CTE only where that CTE is in scope, and the target of an `INSERT`, `UPDATE` or `DELETE` is always a table. A BigQuery wildcard table (`dataset.events_*`) needs its whole dataset in scope, with nothing in it excluded.
5. Quarry's own tables (`_sa_…`) are refused.
6. Functions that read data without naming a table are refused, because step 4 only sees tables by name. That covers table functions other than a few that make rows from values (`generate_series`, `unnest`, `json_each`, Snowflake's `FLATTEN`, ClickHouse's `numbers`, …), and functions that take a table name or SQL text (`query_to_xml`, `table_to_xml`, `ts_stat`), change session settings (`set_config`), or reach files and other servers (`remote`, `merge`, `url`, `dblink`, `read_files`, `pg_read_file`, …).

Direct SQL from the query editor goes through the same checks and is limited to reads.

For SQLite, PostgreSQL, MySQL and ClickHouse, `query` and the query editor also run on a **read-only connection**, so the database itself refuses a write the checks missed. The server's own reads (schema loads, the table finder) use one too:

| Database | How |
|---|---|
| SQLite | The file is opened read-only (`mode=ro`) |
| PostgreSQL | Every transaction is read-only (psycopg2's `readonly` session mode) |
| MySQL | `SET SESSION TRANSACTION READ ONLY` |
| ClickHouse | The `readonly = 2` setting |

Snowflake, BigQuery and Databricks have no such session switch, so for them the account's privileges are the only limit below the checks.

**What the checks can't see:** a function that writes, such as a stored procedure called from inside a `SELECT`, parses as a read. A read-only connection still refuses the write.

![The query editor, open on the agent's SQL](assets/screenshots/direct-sql.png)

Write access is off unless an admin grants it per user and source. Even with write access, the account Quarry connects with is the final limit. Give each data source an account with only the privileges you want the agent to have. [Data sources](data-sources.md) lists them for each database.

## What the LLM provider sees

Quarry sends the provider:

- the user's messages, and the agent's instructions and reference notes;
- **schema information** for the sources the user may access: source names and kinds, table and column names, column types, table comments and approximate row counts;
- **query results the agent asks for:**
  - a result of up to `QUARRY_MAX_DISPLAY_ROWS` rows (default 200) is sent in full;
  - a longer one is sent as its first `QUARRY_LLM_SAMPLE_ROWS` rows (default 50), plus per-column statistics over up to 10,000 rows: minimum, maximum and mean, or the number of distinct values and the three most common;
- anything else the agent's program prints, and error messages;
- for uploaded files: their columns, and query results as above.

Quarry doesn't send:

- data source credentials;
- results of direct SQL from the query editor;
- table previews from the help panel;
- anything from sources or tables outside the user's access.

If query results must not leave your network, use a provider and model you're allowed to send them to. To send less, set `QUARRY_LLM_SAMPLE_ROWS` and `QUARRY_MAX_DISPLAY_ROWS` lower.

## Accounts and sessions

- Passwords are stored as bcrypt hashes.
- Signing in sets an `HttpOnly` cookie that lasts 24 hours. Changing or resetting a password signs out the user's other sessions.
- Sign-in attempts are limited to 10 a minute per username. Past that, the server answers "too many attempts" until the minute is up, even for the right password.
- Each chat belongs to the user who started it. Its messages, results, files and uploads are refused to everyone else, admins included.
- Messages, direct queries and uploads are rate-limited per user (20 a minute).
- Admins can read an [audit log](users-and-access.md#audit-log) of every SQL statement run against a data source.

## Running it safely

- **Serve it over HTTPS.** Quarry itself speaks plain HTTP. Beyond your own machine, put it behind a reverse proxy that terminates TLS, such as Caddy, nginx or a cloud load balancer.
- **Protect `admin.db`.** Data source passwords, tokens and service-account keys are stored in it in plain text. In Docker it's in the `/data` volume. Restrict access to the volume and to its backups.
- **Use least-privilege database accounts,** read-only where you don't need writes. For Snowflake, BigQuery and Databricks this is the only database-side limit.
- **Choose a strong `ADMIN_PASSWORD`.** The `admin` account can read every source. The Docker image listens on all interfaces; natively, the server listens only on `127.0.0.1` by default.

Found a security problem? See [SECURITY.md](https://github.com/everdance/quarry/blob/main/SECURITY.md) for how to report it privately.
