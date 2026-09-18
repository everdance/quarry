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
