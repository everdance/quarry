# Users and access

## Roles

| Role | Can |
|---|---|
| `admin` | Manage users, data sources and grants; read the audit log; read and write every table in every source's scope |
| `user` | Chat, query, upload files and save queries, within their access |

The first run creates one admin, named `admin`, with the password from `ADMIN_PASSWORD`. Admins add more users in the **Users** panel (sidebar footer) and can make any user an admin. Quarry won't delete or demote the last admin.

### Passwords

- **Your own:** click your name in the sidebar footer. You'll need your current password, and your other sessions are signed out.
- **Someone else's (admins):** the key button on their row in the **Users** panel sets a new password. They're signed out everywhere and sign in again with the new one.

![The Users panel](assets/screenshots/users.png)

## Access per data source

For each user and data source, an admin picks one of:

| Access | The user sees |
|---|---|
| **Full** | Every table in the source's [scope](data-sources.md#scope-which-tables-a-source-covers) |
| **Limited** | Only tables matching the grant's patterns, within the source's scope |
| **None** | Nothing: the source doesn't appear for them at all |

A separate **Write** checkbox lets the agent change data for that user on the tables they can see: add, update and delete rows, or copy them in from another source. Without it, they can only read. See [Uploads and changing data](uploads-and-writes.md).

**A user with no grant on a source can read all of it and write none of it.** To keep a source from a user, set it to **None**.

### Limited patterns

**Limited** takes the same patterns as a source's scope, e.g. `sales, public.orders, !public.salaries`:

- `sales`: every table in the schema;
- `public.orders`: one table;
- `*` and `?` wildcards;
- a leading `!` excludes.

The patterns can only narrow the source's scope. A pattern outside it matches nothing.

### When changes apply

New access applies from the user's next request: their next message or query, or the next time they open the help panel. No restart or new sign-in is needed.

## Where access is enforced

The same rule decides access everywhere a user can reach data:

- the tables listed to the agent at the start of a chat, and its discovery tools;
- every SQL statement the agent runs, checked in the sandbox before it reaches the database;
- direct SQL from the query editor (`SELECT` only);
- the help panel's table finder and previews.

[Security and privacy](security.md) describes the checks themselves.

## Audit log

Admins open the audit log from the document icon in the sidebar footer. It records each SQL statement run against a data source, by the agent or from the query editor: who ran it, on which source, which tables it touched, how many rows, and whether it succeeded. Filter by user (name or ID), session, source or outcome, and click an entry to see its full SQL and, if it failed, the error.

![The audit log filtered to one user, with an entry expanded to its full SQL](assets/screenshots/audit.png)
