"""A stand-in for databricks.sql.connect, for the sandbox driver tests.

There is no local emulator for a Databricks SQL warehouse. This fake runs
the SQL on an in-memory DuckDB (shared by every fake connection, like one
warehouse) and turns results into rows with the real connector's own
conversion (ResultSet._convert_arrow_table), so cells have the types the
real connector returns: date, datetime, Decimal, numpy arrays for ARRAY
columns, dicts for STRUCT columns.

It checks the driver, not Databricks SQL: connection arguments (the
default catalog/schema come from the scope), result handling, the guard.

install() patches databricks.sql.connect and returns the shared DuckDB
connection, for test setup. uninstall() restores the real connect.
connect_calls lists the keyword arguments of every connect().
"""

import types
import warnings

import duckdb
import databricks.sql
from databricks.sql.result_set import ResultSet

_real_connect = databricks.sql.connect
_db = None
connect_calls = []


class _Cursor:
    def __init__(self, db):
        self._db = db
        self.description = None
        self.rowcount = -1
        self._rows = []

    def execute(self, sql, params=None):
        res = self._db.execute(sql, params or [])
        self._rows, self.description, self.rowcount = [], None, -1
        if res.description is None:
            return self
        names = [d[0] for d in res.description]
        head = sql.lstrip().split(None, 1)[0].upper() if sql.strip() else ""
        if head in ("INSERT", "UPDATE", "DELETE", "MERGE"):
            # DuckDB answers DML with one row holding the affected count.
            row = res.fetchone()
            self.rowcount = int(row[0]) if row else 0
            return self
        # DuckDB 1.x: fetch_arrow_table(); 2.x: to_arrow_table() (which warns
        # about an extra copy on a DB-API result: irrelevant for test rows).
        fetch = getattr(res, "to_arrow_table", None) or res.fetch_arrow_table
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            table = fetch()
        self.description = [(n, None, None, None, None, None, None) for n in names]
        shim = types.SimpleNamespace(
            description=self.description,
            connection=types.SimpleNamespace(disable_pandas=False))
        self._rows = ResultSet._convert_arrow_table(shim, table)
        return self

    def fetchall(self):
        rows, self._rows = self._rows, []
        return rows

    def close(self):
        pass


class _Connection:
    def __init__(self, db, catalog, schema):
        # Each connection gets its own DuckDB cursor, so USE stays per session.
        self._db = db.cursor()
        if catalog and schema:
            self._db.execute(f'USE "{catalog}"."{schema}"')
        elif schema:
            self._db.execute(f'USE "{schema}"')

    def cursor(self):
        return _Cursor(self._db)

    def commit(self):
        pass

    def close(self):
        self._db.close()


def _connect(server_hostname=None, http_path=None, access_token=None,
             catalog=None, schema=None, **kwargs):
    connect_calls.append(dict(server_hostname=server_hostname, http_path=http_path,
                              access_token=access_token, catalog=catalog, schema=schema))
    if not access_token:
        raise RuntimeError("fake Databricks: no access token")
    return _Connection(_db, catalog, schema)


def install():
    global _db
    _db = duckdb.connect(":memory:")
    connect_calls.clear()
    databricks.sql.connect = _connect
    return _db


def uninstall():
    global _db
    databricks.sql.connect = _real_connect
    if _db is not None:
        _db.close()
        _db = None
