# SqlCap API Reference

The `dbs` map provides access to all datasources. Each entry is scoped to the authenticated user's allowed tables; any attempt to reference an unauthorised table returns `SqlErr`.

```Jo
val db = dbs["mydb"]   // replace with the actual datasource ID
```

## Methods

```
db.allowedTables() → List[String]
```
Returns the list of table names this user may access (read or write).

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
- **Always creates a downloadable CSV file** — a download link appears in the data pane for every result
- For results over 100 rows, display is capped at 100; the full dataset is in the CSV

Prints one of:
```json
{"type":"table","sql":"SELECT ...","columns":["name","price"],"rows":[["Widget","9.99"]],"rowCount":1,"fileRef":"query_abc123.csv"}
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

`exportResult` always writes a CSV automatically. The `fileRef` in the output JSON is picked up by the UI and shown as a download link in both the data pane and the message bubble — no extra steps needed.
