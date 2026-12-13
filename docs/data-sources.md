# Data sources

Admins add, edit, test and remove data sources in the **Data Sources** panel, opened from the database icon in the sidebar footer. Changes apply immediately, without a restart. Credentials are stored in `admin.db`. The edit form never shows a stored password, token or key: leave the field blank to keep it.

Supported data sources: SQLite, PostgreSQL, MySQL, ClickHouse, Snowflake, Databricks and BigQuery.

![The Data Sources panel: each source's kind, name and connection status](assets/screenshots/datasources.png)

## Scope: which tables a source covers

Every data source except SQLite has a scope field (named **Schemas**, **Datasets** or **Other databases**, depending on the database). It's a comma-separated list of patterns:

| Pattern | Means |
|---|---|
| `sales` | Every table in the schema `sales` |
| `sales_*`, `stg_?` | Wildcards: `*` any characters, `?` one |
| `sales.orders` | One table |
| `!sales.salaries`, `!tmp_*` | Excluded, even if another entry covers it |

Names have as many levels as the database has: `schema` on PostgreSQL, `database.schema` on Snowflake, `catalog.schema` on Databricks, `dataset` or `project.dataset` on BigQuery. A table is named one level further down (`sales.orders`, `SALES.PUBLIC.ORDERS`).

**The first entry is the default.** Its tables keep bare names (`orders`), and the agent writes them that way. Tables elsewhere are qualified (`analytics.events`).

The scope is the outer limit for everyone, admins included. [User grants](users-and-access.md) can narrow it per user, never widen it.

## Status and testing

Each source shows its status in the panel: connected, checking, or the connection error. **Test** reconnects and reloads the source's schema. The help panel hides sources that aren't connected.

## Query timeouts

**Query timeout (seconds)** stops any query that runs longer, whether the agent or the query editor ran it (0 = no limit). PostgreSQL, MySQL, ClickHouse, Snowflake and BigQuery enforce it. On Databricks, set a statement timeout on the SQL warehouse instead (**Edit → Advanced options**). SQLite has no timeout.

## Browsing a source

Everyone can browse what they have access to in the help panel: search tables and columns, open a table to see its columns, and preview its first rows in the data pane. In a schema or a table, **↻** resyncs that schema from the database, picking up tables added, dropped or changed since the last scan (see [Schema metadata](#schema-metadata)).

![A Databricks table's columns, with its first rows previewed](assets/screenshots/finder-table.png)

## Schema metadata

Quarry keeps each data source's tables, columns, comments and row counts in `admin.db`. When Quarry restarts, it scans PostgreSQL, MySQL, ClickHouse and SQLite sources again. Warehouses (Snowflake, Databricks, BigQuery) are served from the stored schema, because a scan costs warehouse time; they're scanned again only when an admin saves or tests the source, or when someone resyncs a schema.

To pick up tables or columns changed since the last scan, open the schema or a table in the help panel and press **↻** (resync). That reloads the schema and replaces what was stored for it: new tables appear, and dropped ones disappear. Anyone who can see the schema can resync it. To resync a whole source, an admin presses **Test** in **Data Sources**.

The agent can still find a table that isn't cached yet: its discovery tools look it up live.

The rest of this page gives each database's fields and the privileges its account needs.

## SQLite

| Field | |
|---|---|
| File path | Path to the `.db` file. A relative path resolves against the app directory |

In Docker, mount the file and give the path inside the container, e.g. `-v ./shop.db:/sources/shop.db:ro` and then `/sources/shop.db`. Mount it read-only unless the agent should write to it.

## PostgreSQL

| Field | |
|---|---|
| Host, Port | Port defaults to 5432 |
| Username, Password | |
| Database | One database per source |
| Schemas | Default `public` when empty |

The account needs `CONNECT` on the database, `USAGE` on each schema and `SELECT` on the tables. For write access, it also needs `INSERT`, `UPDATE` and `DELETE`.

## MySQL

| Field | |
|---|---|
| Host, Port | Port defaults to 3306. Use `127.0.0.1` rather than `localhost`, or the driver tries a Unix socket |
| Username, Password | |
| Database | The default database: its tables keep bare names |
| Other databases | Optional: more databases, such as `staging_*`. Their tables are named `database.table` |

The account needs `SELECT` on those databases, plus `INSERT`, `UPDATE` and `DELETE` for writes.

## ClickHouse

| Field | |
|---|---|
| Host, Port | 8123 for HTTP; 8443 or 443 for HTTPS (ClickHouse Cloud uses 8443) |
| Username, Password | |
| Database | The default database |
| Other databases | Optional, as for MySQL |

The account needs `SELECT` on those databases. ClickHouse has no transactions, so each of the agent's `INSERT`s takes effect as it runs.

## Snowflake

| Field | |
|---|---|
| Account | The account identifier: `orgname-accountname`, or a locator such as `xy12345.us-east-1` |
| Username | |
| Password | The password, or a programmatic access token (PAT) |
| Warehouse | The warehouse queries run on |
| Schemas | `DATABASE.SCHEMA` entries, e.g. `SALES.PUBLIC, SALES.STAGING_*`. Several databases are allowed. The first entry is the default |

There's no Database field: each scope entry names its database.

There's no Role field either: Quarry uses the user's **default role**. That role needs `USAGE` on the warehouse, the databases and the schemas, and `SELECT` on the tables. To choose the role:

```sql
ALTER USER quarry_user SET DEFAULT_ROLE = analyst;
```

By default, Snowflake accepts a **PAT** only from a user under a network policy. Create a network rule and policy that allow the address Quarry connects from, and attach the policy to the user.

## Databricks

| Field | |
|---|---|
| Host | The workspace host without `https://`, e.g. `dbc-1234abcd-5678.cloud.databricks.com` |
| Token | A personal access token |
| HTTP Path | From the SQL warehouse's **Connection details**, e.g. `/sql/1.0/warehouses/abc123` |
| Schemas | `catalog.schema` entries, e.g. `samples.tpch, main.sales_*`. The first entry is the default |

The token's user needs **Can use** on the warehouse and, in Unity Catalog, `USE CATALOG`, `USE SCHEMA` and `SELECT`. Add `MODIFY` for writes.

A stopped warehouse starts on the first query, which can take a minute or two.

## BigQuery

| Field | |
|---|---|
| Project ID | The billing project, where query jobs run and are billed |
| Service account key (JSON) | Paste the whole key file. It's checked when you save |
| Datasets | `dataset` (in the billing project) or `project.dataset` entries. The first entry is the default |

The service account needs **BigQuery Job User** on the billing project and **BigQuery Data Viewer** on the datasets; for writes, **BigQuery Data Editor** instead of Data Viewer.

Each source has its own key, so different sources can use different accounts. A source without a key uses Application Default Credentials: on a laptop, `gcloud auth application-default login`; on Google Cloud, the instance's service account. `GOOGLE_APPLICATION_CREDENTIALS` isn't used, because the agent's queries run in a sandbox that doesn't see the server's environment. To use a particular key, paste it in the form.