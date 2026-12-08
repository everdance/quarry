-- The Demo data source: a small product catalog.
-- On the first run (no data source ever saved), Quarry builds data/demo.db
-- from this file and registers it as "Demo" (Bootstrap.registerDemo).
-- Safe to re-run: all statements use IF NOT EXISTS / INSERT OR IGNORE.

-- ── Business tables (sample product catalog schema) ───────────────────────────

CREATE TABLE IF NOT EXISTS categories (
  id        INTEGER PRIMARY KEY,
  name      TEXT NOT NULL,
  parent_id INTEGER REFERENCES categories(id)
);

CREATE TABLE IF NOT EXISTS products (
  id        INTEGER PRIMARY KEY,
  name      TEXT NOT NULL,
  category  INTEGER REFERENCES categories(id),
  price     REAL,
  stock     INTEGER DEFAULT 0,
  sku       TEXT UNIQUE
);

CREATE TABLE IF NOT EXISTS pricing_tiers (
  id          INTEGER PRIMARY KEY,
  product_id  INTEGER REFERENCES products(id) ON DELETE CASCADE,
  min_qty     INTEGER NOT NULL,
  unit_price  REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id             INTEGER PRIMARY KEY,
  product_id     INTEGER REFERENCES products(id),
  quantity       INTEGER NOT NULL,
  customer_email TEXT,
  status         TEXT DEFAULT 'pending',  -- pending | fulfilled | cancelled
  created_at     TEXT DEFAULT (datetime('now'))
);

-- ── Sample data ───────────────────────────────────────────────────────────────

INSERT OR IGNORE INTO categories (id, name, parent_id) VALUES
  (1, 'Electronics',   NULL),
  (2, 'Accessories',   NULL),
  (3, 'Cables',        2),
  (4, 'Storage',       1);

INSERT OR IGNORE INTO products (id, name, category, price, stock, sku) VALUES
  (1, 'Widget A',        1, 29.99,  3,   'W-001'),
  (2, 'Gadget B',        1, 49.99,  7,   'G-042'),
  (3, 'USB-C Cable 1m',  3,  9.99,  120, 'C-101'),
  (4, 'USB-C Cable 2m',  3, 12.99,  85,  'C-102'),
  (5, 'SD Card 64GB',    4, 19.99,  0,   'S-064'),
  (6, 'SD Card 128GB',   4, 34.99,  42,  'S-128'),
  (7, 'Carrying Case',   2, 24.99,  15,  'A-009');

INSERT OR IGNORE INTO pricing_tiers (product_id, min_qty, unit_price) VALUES
  (1, 1,  29.99),
  (1, 10, 24.99),
  (2, 1,  49.99),
  (2, 5,  42.99),
  (3, 1,   9.99),
  (3, 20,  7.99),
  (4, 1,  12.99),
  (4, 20,  9.99);

INSERT OR IGNORE INTO orders (id, product_id, quantity, customer_email, status, created_at) VALUES
  (1,  1, 2,  'alice@example.com',  'fulfilled', '2026-09-01 10:00:00'),
  (2,  2, 1,  'bob@example.com',    'fulfilled', '2026-09-02 11:30:00'),
  (3,  3, 5,  'alice@example.com',  'fulfilled', '2026-09-03 09:15:00'),
  (4,  5, 1,  'carol@example.com',  'cancelled', '2026-09-05 14:00:00'),
  (5,  6, 3,  'dave@example.com',   'fulfilled', '2026-09-08 16:45:00'),
  (6,  1, 1,  'eve@example.com',    'pending',   '2026-09-10 08:00:00'),
  (7,  2, 2,  'frank@example.com',  'pending',   '2026-09-12 13:20:00'),
  (8,  4, 10, 'alice@example.com',  'fulfilled', '2026-09-14 10:10:00');
