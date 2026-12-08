# Security and privacy

Quarry lets an LLM write programs that run against your databases. This page covers what those programs can and can't do, what's checked, and what leaves your machine.

## What the agent's code can do

The agent answers by writing a short program in [Jo](https://jo-lang.org). Quarry compiles it against one small interface and runs it. The interface gives the program, for each data source the user may access, a `SqlCap` with three operations:

| Operation | Does |
|---|---|
| `query(sql)` | Runs one `SELECT` |
| `mutate(sql)` | Runs one `INSERT`, `UPDATE` or `DELETE`, only if the user has write access |
| `exportResult(result, sql)` | Shows a result in the data pane |

The program has nothing else to reach for. It has no imports, no file or network access, and no database drivers or connection details. Code that tries to use anything outside the interface doesn't compile, so it never runs. This is the compiler's guarantee, not a filter on the generated text.

The program runs in a separate process, next to Quarry's trusted runtime, which holds the connections. That process's environment holds only `PATH` and the session's settings: the server's own variables, such as your LLM key, aren't there. The settings include the connection details of the sources the user may access, because the runtime needs them. The generated code has no way to read them.

The process isn't an OS-level sandbox, such as a container or seccomp; the boundary is the compiler. Running Quarry in its Docker image adds a container around everything.

## What's checked before SQL runs

Every statement from the agent goes through these checks, inside the trusted runtime, before it reaches the database:

1. It must parse ([sqlglot](https://github.com/tobymao/sqlglot), in the source's own dialect).
2. DDL is always refused: `CREATE`, `DROP`, `ALTER`, `TRUNCATE`.
3. The statement must match the operation: `SELECT` for `query`, `INSERT`/`UPDATE`/`DELETE` for `mutate`.
4. Every table it touches is found, including in subqueries, CTEs and `UNION`s. Each is resolved to its full name and must be inside what the user may access: the source's scope, narrowed by their grant.
5. Quarry's own tables (`_sa_…`) are refused.

Direct SQL from the query editor goes through the same checks and is limited to `SELECT`.

![The query editor, open on the agent's SQL](assets/screenshots/direct-sql.png)

Write access is off unless an admin grants it per user and source. Even with write access, the account Quarry connects with is the final limit. Give each data source an account with only the privileges you want the agent to have. [Data sources](data-sources.md) lists them per kind.

## What the LLM provider sees

Quarry sends the provider:

- the user's messages, and the agent's instructions and reference notes;
- **schema information** for the sources the user may access: source names and kinds, table and column names, column types, table comments and approximate row counts;
- **query results the agent asks for:**
  - a result of up to `max_display_rows` rows (default 200) is sent in full;
  - a longer one is sent as its first `llm_sample_rows` rows (default 50), plus per-column statistics over up to 10,000 rows: minimum, maximum and mean, or the number of distinct values and the three most common;
- anything else the agent's program prints, and error messages;
- for uploaded files: their columns, and query results as above.

Quarry doesn't send:

- data source credentials;
- results of direct SQL from the query editor;
- table previews from the help panel;
- anything from sources or tables outside the user's access.

If query results must not leave your network, use a provider and model you're allowed to send them to. Set `llm_sample_rows` and `max_display_rows` low to reduce how much is sent.

## Accounts and sessions

- Passwords are stored as bcrypt hashes.
- Signing in sets an `HttpOnly` cookie that lasts 24 hours. Changing or resetting a password signs out the user's other sessions.
- Messages, direct queries and uploads are rate-limited per user (20 a minute).
- Admins can read an [audit log](users-and-access.md#audit-log) of every SQL statement run against a data source.

## Running it safely

- **Serve it over HTTPS.** Quarry itself speaks plain HTTP. Beyond your own machine, put it behind a reverse proxy that terminates TLS, such as Caddy, nginx or a cloud load balancer.
- **Protect `admin.db`.** Data source passwords, tokens and service-account keys are stored in it in plain text. In Docker it's in the `/data` volume. Restrict access to the volume and to its backups.
- **Use least-privilege database accounts,** read-only where you don't need writes.
- **Choose `ADMIN_PASSWORD` like any admin password.** Natively, the server listens on `127.0.0.1` by default; the Docker image listens on all interfaces.
