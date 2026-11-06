# Why Harpe + Jo Instead of Python

## The Core Problem: Running LLM-Generated Code

The agent doesn't just call a SQL tool — it generates and runs arbitrary Jo programs (`Guest.jo`). That's powerful, but dangerous. The sandbox must guarantee that LLM-generated code cannot access anything it wasn't explicitly given.

In Python, safely sandboxing LLM-generated code is notoriously hard:
- `RestrictedPython` is fragile and frequently bypassed
- `import os`, `__import__('subprocess')`, `exec()`, and attribute access tricks offer dozens of escape vectors
- Real isolation requires Docker/bwrap/subprocess, adding significant operational overhead

In Jo/harpe, the capability model makes this a **compile-time guarantee**:
- If `sqlite3` isn't passed in as a capability, guest code won't compile — there is no import mechanism to abuse
- The `SqlCap` interface is the only thing LLM-generated code can see; the type system enforces it
- No runtime jailbreak vectors because the language itself has no ambient authority

## Comparison

| Concern | Python | Jo + Harpe |
|---|---|---|
| Prevent LLM from importing sqlite3 directly | Runtime blocking (fragile) | Compile-time — capability not declared, won't compile |
| Prevent filesystem/network access | Sandbox wrappers or Docker | Not expressible in the guest module |
| Type-safe capability interface | Duck typing, easy to accidentally leak | Interface enforced by compiler |
| Depth of trust model | One layer (runtime checks only) | Two layers: compile-time + runtime AST validation |

## Defense in Depth

The runtime `SqlCapImpl` checks (sqlglot AST validation per call) still exist as a second enforcement layer. In Python, those runtime checks would be the *only* defense. In Jo, they are a backup behind compile-time sandboxing.

See [PLAN.md](../PLAN.md#3-sql-scoping--the-core-security-model) for the full security model.

## Tradeoff

Jo/harpe is a less mature ecosystem — fewer libraries, smaller community, less tooling. If this app didn't need to execute LLM-generated code, Python would be the simpler choice.

## Could This Be Done With a SQL-Only Tool?

Yes — and the answer depends entirely on how much analytical power you need from the LLM.

**The SQL-only approach:** The LLM receives the schema, produces a SQL string, and a Python tool validates and executes it. No arbitrary code generation, no sandbox needed. The security model reduces to what `DB.validateQuery` already does: parse with sqlglot, enforce SELECT-only, block `_sa_*` tables, check the table allowlist. This is essentially what `handleDirectQuery` does today — the LLM-driven agent path could follow the same pattern.

**What you'd lose:** The current agent can write programs that do multi-step logic — join results across datasources in memory, transform data, produce charts, loop over tables. A SQL-only tool constrains the LLM to what a single statement can express per call. For most "ask questions, get a table back" use cases that's sufficient, but it limits analytical depth.

**When SQL-only is the right call:**
- Use case is straightforward data retrieval and aggregation
- Single datasource per question (no in-memory cross-source joins needed)
- Operational simplicity matters more than expressive power
- Python is the preferred stack

**When Jo + sandbox earns its complexity:**
- LLM needs to run multi-step programs (loop, transform, chart)
- Multiple datasources need to be combined in ways SQL can't express alone
- Compile-time capability enforcement is a hard requirement (regulated environment)

In short: a Python + SQL-only tool is simpler and sufficient for most deployments. The Jo/sandbox architecture only pays off when you need the LLM to run arbitrary computation safely.
