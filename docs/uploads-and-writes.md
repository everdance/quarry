# Uploads and changing data

Quarry does more than answer questions. You can bring your own spreadsheets into a chat and, with write access, have the agent update rows or copy data from one source to another.

![Margins from an uploaded Excel price list, compared with prices in the Demo database](assets/screenshots/chat-upload.png)

## Uploading a file

Click the paperclip in the chat box, or drop or paste a file onto the chat. Quarry accepts:

- CSV (`.csv`);
- Excel (`.xlsx` and `.xls`). Only the first sheet is read.

Each file becomes a table in the chat's **Uploads** source. It's named after the file: `Supplier Prices 2027.xlsx` becomes `supplier_prices_2027`. The column names come from the header row. Uploading another file with the same name replaces the table.

Then ask about it like any other table, on its own or together with your databases. For example: "What's our margin on each product at the supplier prices in the uploaded file?"

What to know about uploads:

- **An upload belongs to its chat.** Other chats, and other users, including admins, can't see it. Deleting the chat deletes its uploads.
- **The agent can read and write uploaded tables** in that chat, regardless of the user's grants on the databases.
- **What the LLM provider sees:** the file's columns and the query results the agent asks for, the same as for a database. See [Security and privacy](security.md#what-the-llm-provider-sees).
- **Uploads count toward the rate limit** of 20 requests a minute per user.

## Questions across sources

The agent can't join tables from two sources in one SQL statement, because each source is a separate database. Instead, it reads from each source and combines the rows in its program. For a small set of rows, such as an uploaded price list, it can also write the values into the other source's query (`WITH prices(sku, price) AS (VALUES …)`). The query editor shows the exact SQL that ran.

## Changing data

![Updating the Demo prices from the uploaded file, then copying the products into a second source](assets/screenshots/chat-write.png)

With **Write** access on a source, you can ask the agent to change its data:

- "Set each Demo product's price to its list_price_2027 from the uploaded file."
- "Mark the pending orders from before June as cancelled."
- "Add a product called Travel Adapter, SKU A-120, at 14.99."
- "Delete the cancelled orders."

The agent runs `INSERT`, `UPDATE` and `DELETE` statements. It deletes only the rows you ask it to remove, with a condition that matches exactly those, and asks first when that's unclear. It never creates, alters or drops tables, and the SQL checks would refuse those statements anyway. A table you want to write into must already exist. The data pane shows the statement and how many rows it affected. The [audit log](users-and-access.md#audit-log) records each statement with the user who asked.

Write access is off by default. An admin grants it per user and source in the **Users** panel; see [Users and access](users-and-access.md). Admins can write to every source. The database account Quarry connects with must also allow the writes; [Data sources](data-sources.md) lists the privileges each database needs.

## Copying data between sources

The agent can copy rows from one source into another, even between different databases, such as SQLite and Snowflake. For example: "Copy every Demo product into the Warehouse products table, with the category name instead of its id." It reads the rows from the first source, transforms them in its program if needed, and inserts them into the second.

A copy needs:

- read access to the tables it reads from;
- **Write** access on the source it writes to;
- an existing destination table whose columns fit the data.

The rows pass through the agent's program, which writes them out as `INSERT` statements. That suits tables of modest size; for bulk loads, use your databases' own tools.

An uploaded file can be copied the same way: "Insert the rows of the uploaded file into the stock_counts table."
