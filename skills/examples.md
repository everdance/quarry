# Example Programs

## List accessible tables

```Jo
namespace sandbox.guest
import sandbox.api.*
import sandbox.caps.*

def runTask(): Unit receives IO.stdout, sql =
  println "Accessible tables: " + sql.allowedTables().join(", ")
```

## Query with data pane output

```Jo
namespace sandbox.guest
import sandbox.api.*
import sandbox.caps.*

def runTask(): Unit receives IO.stdout, sql =
  val result = sql.query("""
    SELECT name, category, price, stock, sku
    FROM products
    ORDER BY category, name
  """)
  sql.printResult(result)

  match result
  case SqlOk(_, _, n) => println n.toString + " products"
  case SqlErr(msg)    => println "Error: " + msg
```

## Aggregation / analytics

```Jo
namespace sandbox.guest
import sandbox.api.*
import sandbox.caps.*

def runTask(): Unit receives IO.stdout, sql =
  val result = sql.query("""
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
  """)
  sql.printResult(result)
  match result
  case SqlOk(_, _, n) => println n.toString + " categories"
  case SqlErr(msg)    => println msg
```

## JOIN across tables

```Jo
namespace sandbox.guest
import sandbox.api.*
import sandbox.caps.*

def runTask(): Unit receives IO.stdout, sql =
  val result = sql.query("""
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
  """)
  sql.printResult(result)
  match result
  case SqlOk(_, _, n) => println n.toString + " pending orders"
  case SqlErr(msg)    => println msg
```

## Low-stock alert

```Jo
namespace sandbox.guest
import sandbox.api.*
import sandbox.caps.*

def runTask(): Unit receives IO.stdout, sql =
  val threshold = 20
  val result = sql.query("""
    SELECT name, sku, stock, price
    FROM products
    WHERE stock < """ + threshold.toString + """
    ORDER BY stock ASC
  """)
  sql.printResult(result)
  match result
  case SqlOk(_, rows, n) =>
    println n.toString + " products below threshold (" + threshold.toString + ")"
  case SqlErr(msg) =>
    println "Error: " + msg
```

## Update stock (write permission required)

```Jo
namespace sandbox.guest
import sandbox.api.*
import sandbox.caps.*

def runTask(): Unit receives IO.stdout, sql =
  val result = sql.mutate("""
    UPDATE products
    SET stock = stock + 50
    WHERE sku = 'AUD-001'
  """)
  sql.printResult(result)
  match result
  case SqlOk(_, _, n) => println "Updated " + n.toString + " row(s)"
  case SqlErr(msg)    => println "Error: " + msg
```

## Inspect a table's schema

```Jo
namespace sandbox.guest
import sandbox.api.*
import sandbox.caps.*

def runTask(): Unit receives IO.stdout, sql =
  println sql.tableSchema("products")
  println sql.tableSchema("orders")
```

## Revenue by category (bar chart, multi-series)

```Jo
namespace sandbox.guest
import sandbox.api.*
import sandbox.caps.*

def runTask(): Unit receives IO.stdout, sql =
  val result = sql.query("""
    SELECT
      p.category,
      COUNT(o.id)               AS orders,
      SUM(o.quantity * p.price) AS revenue
    FROM products p
    LEFT JOIN orders o ON o.product_id = p.id
    GROUP BY p.category
    ORDER BY revenue DESC
  """)
  sql.printChart(result, "bar", "category", ["revenue", "orders"])
  match result
  case SqlOk(_, _, n) => println n.toString + " categories"
  case SqlErr(msg)    => println msg
```

## Order status breakdown (pie chart)

```Jo
namespace sandbox.guest
import sandbox.api.*
import sandbox.caps.*

def runTask(): Unit receives IO.stdout, sql =
  val result = sql.query("""
    SELECT status, COUNT(*) AS count
    FROM orders
    GROUP BY status
    ORDER BY count DESC
  """)
  sql.printChart(result, "pie", "status", ["count"])
  match result
  case SqlOk(_, _, n) => println n.toString + " status groups"
  case SqlErr(msg)    => println msg
```

## Revenue by product (JOIN + aggregation)

```Jo
namespace sandbox.guest
import sandbox.api.*
import sandbox.caps.*

def runTask(): Unit receives IO.stdout, sql =
  val result = sql.query("""
    SELECT
      p.name,
      p.category,
      COUNT(o.id)          AS order_count,
      SUM(o.quantity)      AS units_sold,
      SUM(o.quantity * p.price) AS revenue
    FROM products p
    LEFT JOIN orders o ON o.product_id = p.id
    GROUP BY p.id, p.name, p.category
    ORDER BY revenue DESC
  """)
  sql.printResult(result)
  match result
  case SqlOk(_, _, n) => println n.toString + " products"
  case SqlErr(msg)    => println msg
```
