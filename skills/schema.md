# Schema Reference

Each datasource's tables are described in the `<datasource-context>` block at the start of the chat. Do not rely on hardcoded table names.

## Small datasources

The block lists every table with its columns, row counts and comments. Write SQL directly from it.

## Large datasources

The block shows only an overview (schemas with table counts). Find what you need with the discovery tools before writing SQL:

- `listNamespaces(datasource)`: schemas you may query, the scope, and the default schema
- `listTables(datasource, namespace, pattern)`: tables of one schema (`""` for all), filtered by a substring or glob
- `searchTables(datasource, keyword)`: tables whose name, columns or comment match a keyword (`datasource` `""` searches every source)
- `describeTables(datasource, tables)`: columns and types of up to 25 tables at once

Describe the tables you will query before writing SQL against them. Use table names exactly as the tools print them.

## Uploaded files

Uploaded files are tables of the `__uploads__` datasource. The same tools work on it.

## Notes

- Each datasource has a scope: the tables you may query. The tools only show tables inside it, and queries outside it return `SqlErr`.
- `_sa_*` tables are internal app tables and are never accessible.
- For API reference see `sql-api.md`. For example programs see `examples.md`.
