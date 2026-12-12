# Example Programs

All programs receive `dbs: Map[String, SqlCap]` — a map of datasource ID → capability.
Replace `"mydb"` with the actual datasource ID (shown in the Data Sources panel).

## Query with data pane output

```Jo
namespace sandbox.guest
import sandbox.api.*

def runTask(): Unit receives IO.stdout, dbs =
  val db   = dbs["mydb"]
  val stmt = """
    SELECT name, category, price, stock, sku
    FROM products
    ORDER BY category, name
  """
  val result = db.query(stmt)
  db.exportResult(result, stmt)
  match result
  case SqlOk(_, _, n) => println n.toString + " products"
  case SqlErr(msg)    => println "Error: " + msg
```

## Aggregation / analytics

```Jo
namespace sandbox.guest
import sandbox.api.*

def runTask(): Unit receives IO.stdout, dbs =
  val db   = dbs["mydb"]
  val stmt = """
    SELECT
      category,
      COUNT(*)        AS product_count,
      SUM(stock)      AS total_stock,
      AVG(price)      AS avg_price,
      MIN(price)      AS min_price,
      MAX(price)      AS max_price
    FROM products
    GROUP BY category
    ORDER BY total_stock DESC
  """
  val result = db.query(stmt)
  db.exportResult(result, stmt)
  match result
  case SqlOk(_, _, n) => println n.toString + " categories"
  case SqlErr(msg)    => println msg
```

## JOIN across tables

```Jo
namespace sandbox.guest
import sandbox.api.*

def runTask(): Unit receives IO.stdout, dbs =
  val db   = dbs["mydb"]
  val stmt = """
    SELECT
      o.id           AS order_id,
      p.name         AS product,
      o.quantity,
      o.status,
      o.customer_email,
      o.created_at
    FROM orders o
    JOIN products p ON o.product_id = p.id
    WHERE o.status = 'pending'
    ORDER BY o.created_at DESC
  """
  val result = db.query(stmt)
  db.exportResult(result, stmt)
  match result
  case SqlOk(_, _, n) => println n.toString + " pending orders"
  case SqlErr(msg)    => println msg
```

## Low-stock alert

```Jo
namespace sandbox.guest
import sandbox.api.*

def runTask(): Unit receives IO.stdout, dbs =
  val db        = dbs["mydb"]
  val threshold = 20
  val stmt = """
    SELECT name, sku, stock, price
    FROM products
    WHERE stock < """ + threshold.toString + """
    ORDER BY stock ASC
  """
  val result = db.query(stmt)
  db.exportResult(result, stmt)
  match result
  case SqlOk(_, _, n) =>
    println n.toString + " products below threshold (" + threshold.toString + ")"
  case SqlErr(msg) =>
    println "Error: " + msg
```

## Update stock (write permission required)

```Jo
namespace sandbox.guest
import sandbox.api.*

def runTask(): Unit receives IO.stdout, dbs =
  val db   = dbs["mydb"]
  val stmt = """
    UPDATE products
    SET stock = stock + 50
    WHERE sku = 'AUD-001'
  """
  val result = db.mutate(stmt)
  db.exportResult(result, stmt)
  match result
  case SqlOk(_, _, n) => println "Updated " + n.toString + " row(s)"
  case SqlErr(msg)    => println "Error: " + msg
```

## Delete cancelled orders (write permission required)

Only when the user asked to remove these rows. The WHERE clause selects exactly them.

```Jo
namespace sandbox.guest
import sandbox.api.*

def runTask(): Unit receives IO.stdout, dbs =
  val db   = dbs["mydb"]
  val stmt = """
    DELETE FROM orders
    WHERE status = 'cancelled'
  """
  val result = db.mutate(stmt)
  db.exportResult(result, stmt)
  match result
  case SqlOk(_, _, n) => println "Deleted " + n.toString + " row(s)"
  case SqlErr(msg)    => println "Error: " + msg
```

## Revenue by category (aggregation — UI auto-renders as chart)

```Jo
namespace sandbox.guest
import sandbox.api.*

def runTask(): Unit receives IO.stdout, dbs =
  val db   = dbs["mydb"]
  val stmt = """
    SELECT
      p.category,
      COUNT(o.id)               AS orders,
      SUM(o.quantity * p.price) AS revenue
    FROM products p
    LEFT JOIN orders o ON o.product_id = p.id
    GROUP BY p.category
    ORDER BY revenue DESC
  """
  val result = db.query(stmt)
  db.exportResult(result, stmt)
  match result
  case SqlOk(_, _, n) => println n.toString + " categories"
  case SqlErr(msg)    => println msg
```

## Order status breakdown (aggregation — UI auto-renders as chart)

```Jo
namespace sandbox.guest
import sandbox.api.*

def runTask(): Unit receives IO.stdout, dbs =
  val db   = dbs["mydb"]
  val stmt = """
    SELECT status, COUNT(*) AS count
    FROM orders
    GROUP BY status
    ORDER BY count DESC
  """
  val result = db.query(stmt)
  db.exportResult(result, stmt)
  match result
  case SqlOk(_, _, n) => println n.toString + " status groups"
  case SqlErr(msg)    => println msg
```

## Revenue by product (JOIN + aggregation)

```Jo
namespace sandbox.guest
import sandbox.api.*

def runTask(): Unit receives IO.stdout, dbs =
  val db   = dbs["mydb"]
  val stmt = """
    SELECT
      p.name,
      p.category,
      COUNT(o.id)               AS order_count,
      SUM(o.quantity)           AS units_sold,
      SUM(o.quantity * p.price) AS revenue
    FROM products p
    LEFT JOIN orders o ON o.product_id = p.id
    GROUP BY p.id, p.name, p.category
    ORDER BY revenue DESC
  """
  val result = db.query(stmt)
  db.exportResult(result, stmt)
  match result
  case SqlOk(_, _, n) => println n.toString + " products"
  case SqlErr(msg)    => println msg
```

## Cross-datasource query (two databases)

```Jo
namespace sandbox.guest
import sandbox.api.*

def runTask(): Unit receives IO.stdout, dbs =
  val warehouse = dbs["warehouse"]
  val crm       = dbs["crm"]

  val salesStmt = """
    SELECT product_id, SUM(quantity) AS units_sold
    FROM orders
    WHERE status = 'completed'
    GROUP BY product_id
  """
  val sales = warehouse.query(salesStmt)
  warehouse.exportResult(sales, salesStmt)

  val custStmt = "SELECT id, name, email FROM customers ORDER BY name"
  val custs    = crm.query(custStmt)
  crm.exportResult(custs, custStmt)

  match sales
  case SqlOk(_, _, n) => println n.toString + " products with completed sales"
  case SqlErr(msg)    => println "Sales error: " + msg
```
