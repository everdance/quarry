# SqlCap API Reference

The `sql` capability is the only way to access the database. It is pre-scoped to the authenticated user's allowed tables; any attempt to reference an unauthorised table returns `SqlErr`.

## Methods

```
sql.allowedTables() → List[String]
```
Returns the list of table names this user may access (read or write).

---

```
sql.tableSchema(table: String) → String
```
Returns the CREATE TABLE DDL for the named table, useful for knowing column names and types. Returns an error string if the table is not accessible.

---

```
sql.query(sql: String) → SqlResult
```
Execute a **SELECT** statement (including JOINs, GROUP BY, CTEs, window functions, subqueries). Complex aggregations are allowed.

Returns `SqlErr` if:
- The SQL cannot be parsed
- The statement is not a SELECT
- Any referenced table is outside the user's read-allowed set
- DDL tokens (CREATE, DROP, ALTER) are detected

---

```
sql.mutate(sql: String) → SqlResult
```
Execute an **INSERT** or **UPDATE** statement. DELETE and DDL are not permitted.

Returns `SqlErr` if the statement type is not INSERT/UPDATE, or any table is outside the write-allowed set.

---

```
sql.exportResult(result: SqlResult, stmt: String) → Unit
```
**Always call this after every query or mutate.** Pass the same `stmt` string you gave to `query`/`mutate` — it is embedded in the JSON so the UI can display the SQL in the inspector.

Results over 100 rows are automatically capped for display; the full dataset is saved to a CSV file and a download link appears in the UI.

The UI auto-detects whether to render a table or chart based on the column types — no chart hint is needed.

Prints one of:
```json
{"type":"table","sql":"SELECT ...","columns":["name","price"],"rows":[["Widget","9.99"]],"rowCount":1}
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
def runTask(): Unit receives IO.stdout, sql
```

Always include `sql` in `receives`.
