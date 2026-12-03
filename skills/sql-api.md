# SqlCap API Reference

The `dbs` map provides access to all datasources. Each entry is scoped to the authenticated user's allowed tables; any attempt to reference an unauthorised table returns `SqlErr`.

```Jo
val db = dbs["mydb"]   // replace with the actual datasource ID
```

## Methods

```
db.allowedTables() → List[String]
```
Returns the list of table names this user may access (read or write), in their shortest form: bare names for tables in the datasource's default location (shown in the `<datasource-context>` heading, e.g. `tables in samples.tpch`), qualified names otherwise.

Queries may use bare or qualified names (`customer`, `tpch.customer`, `samples.tpch.customer`); a qualified name must point at an allowed table — the same table name in another schema or catalog is a different table and is refused.

---

```
db.tableSchema(table: String) → String
```
Returns the CREATE TABLE DDL for the named table. Returns an error string if the table is not accessible.

---

```
db.query(sql: String) → SqlResult
```
Execute a **SELECT** statement (including JOINs, GROUP BY, CTEs, window functions, subqueries).

Returns `SqlErr` if the SQL cannot be parsed, is not a SELECT, references an unauthorised table, or contains DDL tokens.

---

```
db.mutate(sql: String) → SqlResult
```
Execute an **INSERT** or **UPDATE** statement. DELETE and DDL are not permitted.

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
