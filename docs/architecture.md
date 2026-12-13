# Architecture

```mermaid
flowchart LR
  B["Browser<br/>Vue app"] -->|HTTP + server-sent events| S["Quarry server<br/>(Jo → Python, Waitress)"]
  S -->|messages, schema, results| L["LLM provider"]
  S -->|catalog, direct SQL, table finder| D[("Data sources")]
  S -->|"compiled program<br/>+ the user's access"| X["Sandbox process<br/>guest program + trusted runtime"]
  X -->|"checked SQL"| D
  S --- A[("admin.db<br/>users, sources, grants,<br/>schema cache, audit log")]
```

## A question, start to finish

![A question answered: the agent's SQL above, its result below](assets/screenshots/chat-table.png)

1. **The browser sends the message** (`POST /api/message`). The chat streams back over server-sent events: the agent's text, the programs it runs, and their results.
2. **The server builds the agent's context.** For each source the user may access, it lists the tables and columns in full for small sources, and only the schemas for large ones. It also adds the agent's instructions (`AGENT.md`) and reference notes (`skills/`).
3. **The LLM can look things up.** Discovery tools (`listNamespaces`, `listTables`, `searchTables`, `describeTables`) answer from the schema cache, filtered by the user's access. The server runs them; they don't touch the sandbox.
4. **The LLM writes a program,** a Jo `runTask` that uses `dbs["<source id>"].query(…)`, and calls the `runCode` tool with it.
5. **The server compiles it** against the sandbox interface (`sandbox/API.jo`). A program using anything else doesn't compile, and the compiler error goes back to the LLM to fix.
6. **The sandbox process runs it** with the user's access passed in. For each statement, the trusted runtime (`sandbox/runtime/`) parses and checks it (`sql/`), runs it through the source's driver, and prints the result as a JSON line.
7. **The server collects the output.** Results go to the data pane and the audit log. The agent sees them too, capped and summarized when they're long. The LLM may run more programs before it answers.

## Components

| Part | Where | Does |
|---|---|---|
| Web app | `assets/` | Vue 3, no build step: chat, data pane, charts (Chart.js), table finder, admin panels |
| HTTP server | `src/Server.jo` | Routes, auth, rate limiting. Waitress serves it, 16 threads |
| Sessions | `src/Session.jo`, `src/SessionHandlers.jo` | One agent loop per chat, run in the background; transcripts in `logs/` |
| Access | `src/Access.jo` | Turns a source's scope and a user's grant into one rule, used everywhere |
| Catalog | `src/Catalog.jo`, `src/db/MetadataStore.jo` | Schema metadata, cached in `admin.db`; search and describe |
| Server-side adapters | `src/db/` | One per kind of database: schema loading, connection tests, direct SQL |
| Sandbox interface | `sandbox/API.jo` | `SqlCap`, the only thing a generated program can use |
| Shared SQL code | `sql/` | The SQL checks, connecting to each database (read-only where it can), and the source settings the server hands the sandbox. Used by both |
| Sandbox runtime | `sandbox/runtime/` | Runs each statement through the checks, then through the source's driver |
| Agent instructions | `AGENT.md`, `skills/` | What the LLM is told, and the notes it can read |

The server is written in Jo and compiled to Python, built on the Harpe framework, which provides the agent loop, the tools, `runCode` and the web server pieces. Database drivers are the usual Python ones.

## Where state lives

| | Native | Docker |
|---|---|---|
| Users, data sources and credentials, grants, audit log, saved queries, cached schemas | `data/admin.db` | `/data/admin.db` |
| A chat's uploads and exported results | `data/<session id>/` | `/data/<session id>/` |
| Chat transcripts | `logs/sessions/<user>/` | `/data/logs/sessions/<user>/` |
| The Demo data source | `data/demo.db` | `/data/demo.db` |

[`QUARRY_DATA_DIR`](configuration.md#server-config) puts all of it, logs included, under one directory; the image sets it to `/data`. `admin.db` holds data source credentials in plain text: see [Running it safely](security.md#running-it-safely).

## Why a compiled sandbox

Sandboxing generated Python is hard: `import`, `exec` and attribute tricks give many ways out, and real isolation usually means a container per run. Here the guest program is Jo, compiled against an interface that only offers `SqlCap`. If the interface doesn't offer something, the program can't refer to it, so the boundary is checked before anything runs. The SQL checks are a second, independent layer on top.

A program, rather than a single SQL string, lets the agent loop, combine results from several sources, and run several statements in one step. Direct SQL from the query editor is a single statement, so it runs without the sandbox, under the same access checks.
