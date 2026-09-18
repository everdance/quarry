# Schema Reference

The database schema is determined by the target database configured in `DB_DSN`.
Do not rely on hardcoded table names — always discover them at runtime.

## How to inspect the schema

```jo
// List tables you have access to
val tables = sql.allowedTables()
println "Accessible tables: " + tables.join(", ")

// Fetch the DDL for a specific table
val ddl = sql.tableSchema("products")
println ddl
```

Call `sql.allowedTables()` before writing any query if you are unsure what
tables are available. Call `sql.tableSchema("tableName")` to see column names
and types before constructing a query against an unfamiliar table.

## Notes

- You can only access tables that your user account has been granted access to.
- `_sa_*` tables are internal app tables and are never accessible.
- For API reference see `sql-api.md`. For example programs see `examples.md`.
