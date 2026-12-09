# Development Milestones

Feature roadmap prioritized by impact and effort.

Milestones 1–6 (backend foundations, UX, agent intelligence, data source management, catalog-scale sources, packaging/release/docs) are done. Their full write-ups are in git history: see `MILESTONES.md` at commit `3bfb593`.

---

## Carried Over

Small items left open by finished milestones. None blocks anything; pick up when relevant.

- **Schema relevance ranking** (from M3.4): per-query ranking of tables and a pin in the table finder were deferred; the static heuristic plus the discovery tools (M5.6) cover the individual-user case.
- **Cloud source from the Docker image** (from M6.1): the M4.3 checklist was never re-run from the image against a cloud source (network access, credential files).
- **Slim image** (from M6.3): a variant without the BigQuery, Snowflake and Databricks drivers.
- **Databricks query timeout**: the adapter doesn't apply `query_timeout`; it is set on the warehouse instead (documented).

### Open questions
- Threshold for full-schema-in-prompt: table count, column count, or token estimate?
- One database per source, or several connection-level defaults (e.g. Postgres multiple databases)? (Proposed: one per source.)
- Small teams on a shared server: would need HTTPS, reverse-proxy and backup docs. (Laptop first was decided in M6.)

---

## Out of Scope (for individual open-source use case)

The following ideas were considered but deprioritized — they target team/enterprise workflows rather than individual data users:

- **Workspace / task / job / automation** — meaningful only with multiple users or scheduled pipelines
- **External connectors (Slack, email)** — adds infrastructure complexity with no solo-user benefit
- **Data migration tooling** — different tool category; out of focus
