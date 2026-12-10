-- The Warehouse source for the chat-write screenshot (scripts/screenshots.py):
--   sqlite3 /tmp/warehouse.db < scripts/fixtures/warehouse.sql
-- then add it in Data Sources as SQLite, id `warehouse`, name `Warehouse`.
CREATE TABLE IF NOT EXISTS products (
  id        INTEGER PRIMARY KEY,
  name      TEXT NOT NULL,
  category  TEXT,
  price     REAL,
  stock     INTEGER DEFAULT 0,
  sku       TEXT UNIQUE
);

CREATE TABLE IF NOT EXISTS stock_counts (
  sku         TEXT,
  counted     INTEGER,
  counted_on  TEXT
);
