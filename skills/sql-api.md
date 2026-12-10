# SqlCap API Reference

The `dbs` map provides access to all datasources. Each entry is limited to its datasource's scope; any statement that references a table outside it returns `SqlErr`.

A `SqlCap` only runs SQL. To find tables and columns, use the schema in the `<datasource-context>` block or the discovery tools (`listNamespaces`, `listTables`, `describeTables`, `searchTables`), not code.

```Jo
val db = dbs["mydb"]   // replace with the actual datasource ID
```

## Methods

Queries may use bare or qualified names (`customer`, `tpch.customer`, `samples.tpch.customer`). Bare names resolve in the datasource's default location (shown in the `<datasource-context>` heading, e.g. `tables in samples.tpch`); a source with no default needs every table qualified. A qualified name must point inside the scope: the same table name in another schema or catalog is a different table and may be refused.

---

```
db.query(sql: String) → SqlResult
```
Execute a **SELECT** statement (including JOINs, GROUP BY, CTEs, window functions, subqueries).

Returns `SqlErr` if the SQL cannot be parsed, is not a SELECT, references a table outside the scope, or contains DDL tokens.

---

```
db.mutate(sql: String) → SqlResult
```
Execute one **INSERT**, **UPDATE** or **DELETE** statement. DDL (CREATE, ALTER, DROP, TRUNCATE) is not permitted. Needs the user's write access on that datasource; otherwise it returns `SqlErr("Write access denied…")`. Use DELETE only for rows the user asked to remove, with a WHERE clause that selects exactly them.

---

```
db.exportResult(result: SqlResult, stmt: String) → Unit
```
**Always call this after every query or mutate.** Pass the same `stmt` string you gave to `query`/`mutate`.

- Displays the result in the data pane (table or chart auto-detected)
- For results over 100 rows, display is capped at 100 and a CSV file is written automatically — a download link appears in the data pane
- For results of 100 rows or fewer, the data pane offers a client-side CSV download; no server file is written

Prints one of:
```json
{"type":"table","sql":"SELECT ...","columns":["name","price"],"rows":[["Widget","9.99"]],"rowCount":1}
{"type":"table","sql":"SELECT ...","columns":[...],"rows":[...],"rowCount":250,"fileRef":"query_abc123.csv","truncated":true,"totalRows":250}
{"type":"error","sql":"SELECT ...","message":"Access denied: ..."}
```

## SqlResult type

```Jo
union SqlResult
  = SqlOk(columns: List[String], rows: List[List[String]], rowCount: Int)
  | SqlErr(message: String)
```

Match on `SqlResult` to handle both cases:

```Jo
match result
case SqlOk(cols, rows, n) =>
  println n.toString + " rows"
  // cols: column names, rows: string-valued cells
case SqlErr(msg) =>
  println "Error: " + msg
```

## Signature reminder

```Jo
def runTask(): Unit receives IO.stdout, dbs =
  val db = dbs["mydb"]
```

## CSV download

`exportResult` writes a server-side CSV only when the result exceeds 100 rows. For smaller results the data pane provides a client-side download button. Either way, no extra steps are needed — do not mention downloads in your reply.
