# User Experience Improvements

Feature improvements evaluated from real users' perspectives. Prioritized by daily impact, not engineering complexity.

---

## User Personas

Three distinct users interact with this tool. Each has different pain points.

| Persona | Background | Primary goal |
|---------|-----------|-------------|
| **Business user** | Exec, PM, ops — no SQL knowledge | Get an answer fast, trust it, share it |
| **Analyst** | Knows SQL, uses this to move faster | Tweak, validate, export results |
| **Admin / dev** | Manages the deployment | Control access, audit what ran |

The technical roadmap (`MILESTONES.md`) is correct about backend gaps. But from a user perspective, **the top problems are almost entirely frontend/UX issues** — many of which require no backend changes.

---

## Tier 1 — Daily Frustration

These cause friction every single session. Ship these first.

### 1. Session names are all "New chat"

**Who it hurts:** Everyone.

The session list shows `s.title || 'New chat'` for every entry. After a few days of use, the sidebar is full of identical "New chat" items. Users can't find yesterday's analysis. This is the most common reason people abandon chat tools.

**Fix:** On `turnFinish`, derive a short title (5–7 words) from the user's first message and write it back to the session record. The LLM is already processing — this can be a simple truncation or a lightweight summarization call. No new UI needed; just populate the existing title field.

---

### 2. Empty state gives users nothing to go on

**Who it hurts:** Business users, new users on every deployment.

The current empty state says "Ask the agent anything about the product catalog." — hardcoded, unhelpful on any non-demo deployment. First-time users stare at a blank screen with no idea what's possible.

**Fix:** Render 3–5 suggested starter questions derived from the actual schema at load time. Examples based on the live tables: "How many orders were placed this week?", "Which products are low on stock?", "Show me revenue by category." One click inserts and sends. This reduces time-to-first-value dramatically for non-technical users.

---

### 3. No follow-up suggestions after responses

**Who it hurts:** Business users, casual users.

After the agent answers, the user is back to a blank textarea with no direction. The agent already has full context — it should surface 2–3 relevant follow-up questions inline ("Want to break this down by category?", "Show me the trend over the last 30 days?").

**Fix:** Include a `suggestions` array in the `turnFinish` event payload. Render them as clickable chips below the agent response in the chat. One click inserts and sends. This keeps exploration flowing and teaches non-technical users what questions are possible.

---

### 4. No copy button on generated SQL

**Who it hurts:** Analysts, power users.

The SQL inspector shows the generated SQL in a `<pre>` block with no copy mechanism. Analysts routinely grab the SQL to paste into their own tools, share with colleagues, or file a data ticket. Users currently have to manually select text inside a styled collapsible box.

**Fix:** Add a copy-to-clipboard icon button in the top-right corner of the `sql-inspector-code` block. Single JS line using `navigator.clipboard.writeText()`.

---

### 5. Result table is not sortable

**Who it hurts:** Analysts.

The result table is a static HTML `<table>`. Users cannot sort by clicking a column header. Every spreadsheet and BI tool they've used has sortable columns. An analyst comparing products by price expects to click "price" to reorder.

**Fix:** Track a `sortCol` and `sortDir` state in the data pane. On column header click, sort `dp.rows` client-side. No backend change needed — the data is already in the browser.

---

## Tier 2 — Weekly Friction

These cause meaningful pain but not on every session.

### 6. Only the last query result is visible

**Who it hurts:** Analysts, power users.

When the agent runs multiple queries in one turn (e.g. schema check → aggregate → detail breakdown), only the last result populates the data pane. Intermediate results are silently discarded. Users often want to see both the summary and the detail.

**Fix:** Collect all `exportResult` calls within a turn into an ordered list. Add a result navigator to the data pane header ("Result 2 of 3 — ◀ ▶") so users can browse all results from the turn.

---

### 7. No way to edit and re-run the generated SQL

**Who it hurts:** Analysts.

Power users see the generated SQL, notice it's almost right, and want to tweak it. Currently they must re-describe the change in natural language and wait for another full LLM round trip. Describing "filter by last 30 days not 7 days" takes longer than just editing the WHERE clause.

**Fix:** Add an "Edit" button to the SQL inspector that makes the `<pre>` editable (or swaps it for a `<textarea>`). A "Run" button re-submits the edited SQL directly via a new `POST /api/run-sql` endpoint, bypassing the LLM. Result updates the data pane in place.

---

### 8. No timestamps or datasource label on sessions and results

**Who it hurts:** Everyone, especially users with multiple datasources.

Session list shows only title and delete. No "3 hours ago" or "yesterday." The data pane shows columns and rows but not which datasource produced them. Users querying multiple databases have no way to confirm they're looking at the right data — a trust issue.

**Fix:** Add `created_at` to session records and render relative timestamps in the sidebar. Add a `datasource_name` field to the `exportResult` event payload and display it as a small label in the data pane header.

---

### 9. Session delete has no confirmation

**Who it hurts:** Everyone.

`deleteSession()` fires immediately on trash icon click. One accidental tap deletes an entire conversation with no recovery. Especially painful once session titles are meaningful (see #1).

**Fix:** Show a brief inline confirmation ("Delete this chat? Yes / No") or a short undo toast ("Chat deleted — Undo" for 5 seconds). No new UI component needed; a local `pendingDelete` state per session item is sufficient.

---

### 10. Token in `sessionStorage` forces re-login on every new tab

**Who it hurts:** Everyone.

`sessionStorage` is scoped to the browser tab. Opening a new tab logs the user out. Users expect to stay logged in across tabs, the same as any web app they use daily.

**Fix:** Move the token to `localStorage` once token expiry (MILESTONES.md M2 #8) is implemented. Without expiry, `localStorage` tokens are a security risk; the two changes should ship together.

---

## Tier 3 — Occasional Pain

Lower frequency, but each one chips away at polish and trust.

### 11. Input disabled while agent is thinking

**Who it hurts:** Fast users, analysts who batch questions.

When `store.busy === true`, the textarea is disabled. Users who type quickly want to compose their next question while the current one processes.

**Fix:** Allow typing during a turn; disable only the send button. Queue or hold the pending message until `turnFinish`, then auto-submit if the user already hit Enter.

---

### 12. Only "Query" and "Count" as quick table actions

**Who it hurts:** New users, analysts exploring unfamiliar schemas.

The sidebar exposes just two table actions: "Query" (template insert) and "Count" (auto-send). The most common analyst action — "show me a sample" — is missing, along with data quality checks.

**Suggested additions:**
- **Sample** → `SELECT * FROM {table} LIMIT 10` (auto-send)
- **Describe** → "What columns does {table} have and what do they mean?" (auto-send)
- **Nulls** → "How many nulls are in each column of {table}?" (auto-send)

---

### 13. No datasource context near the input

**Who it hurts:** Users with multiple datasources.

On a multi-datasource deployment the input gives no indication of which database the agent will query by default. Users ask a question and get confused when the agent picks an unexpected datasource.

**Fix:** Show a small "Querying: [Datasource Name]" hint below the composer, or a lightweight datasource selector (dropdown) that injects the target into the message context.

---

### 14. Small results can't be copied as text

**Who it hurts:** Business users sharing findings in Slack, Notion, email.

The download button appears for results with a file reference. But for a 5-row result, downloading a `.csv` file is overkill. Users want to paste directly into a message or doc.

**Fix:** Add a "Copy as Markdown table" button that formats `dp.columns` and `dp.rows` as a Markdown table and writes it to the clipboard. Instantly shareable anywhere that renders Markdown.

---

### 15. Charts lack titles and have no scatter plot

**Who it hurts:** Analysts presenting results to stakeholders.

Charts auto-render well, but: there is no chart title, all series use default colors, and scatter plots (for distributions and correlations) are unsupported. A chart shared in a meeting slide or Notion doc needs a readable title at minimum.

**Fix:** Derive a chart title from `dp.sql` or the last user message. Expose a title input field in the chart options panel. Add scatter as a fourth chart type. Stretch: an "Export chart as PNG" button via `canvas.toBlob()`.

---

## Sprint Suggestion

Items 1, 4, 5, 8, 9, 12, and 14 are all frontend-only changes. They can ship in a single focused sprint with zero backend modifications, yet they address the top frustrations of every user persona.

| # | Feature | Backend needed? | Effort |
|---|---------|----------------|--------|
| 1 | Auto-title sessions | Yes (write title on turnFinish) | Low |
| 2 | Suggested starter questions | Yes (schema → suggestions) | Medium |
| 3 | Follow-up suggestions | Yes (LLM suggestions in turnFinish) | Medium |
| 4 | Copy SQL button | No | Low |
| 5 | Sortable result table | No | Low |
| 6 | Multi-result navigation | Yes (collect all exportResults) | Medium |
| 7 | Edit & re-run SQL | Yes (new /api/run-sql endpoint) | Medium |
| 8 | Timestamps + datasource label | Partial (add fields to events) | Low |
| 9 | Delete confirmation | No | Low |
| 10 | localStorage token + expiry | Yes (requires token TTL) | Low |
| 11 | Queue input while busy | No | Low |
| 12 | More table actions | No | Low |
| 13 | Datasource hint near input | No | Low |
| 14 | Copy result as Markdown | No | Low |
| 15 | Chart titles + scatter | No | Low |
