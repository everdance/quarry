"""Screenshots and the README GIF, taken from a running Quarry.

    make screenshots          # or: python scripts/screenshots.py [--only NAME ...] [--no-gif]

Settings (environment):
    QUARRY_URL             the running app (default http://127.0.0.1:8765)
    QUARRY_SHOT_USER       an admin login (the Data Sources and Users panels need one)
    QUARRY_SHOT_PASSWORD
    QUARRY_SHOT_TABLE_Q    the question for the table shots (default below)
    QUARRY_SHOT_CHART_Q    the question for the chart shots and the GIF
    QUARRY_SHOT_WRITE=1    also take chat-upload and chat-write (see below)

chat-upload and chat-write CHANGE DATA, so they run only with
QUARRY_SHOT_WRITE=1, on a throwaway instance set up as in
docs/contributing.md: the Demo source plus a SQLite source named Warehouse
made from scripts/fixtures/warehouse.sql. They upload
scripts/fixtures/supplier_prices_2027.xlsx, update the Demo prices from it
and copy the Demo products into Warehouse.

Everything the login can see may end up in the images, which are published
with the docs. Point it at an instance with public data only (the sample
databases). Hosts and account IDs are blurred in the Data Sources panel, and
connection errors too, but source names, schemas, tables and query results
are not. The audit log shot is filtered to the screenshot user, so other
users' queries stay out of it; use an account made for screenshots. Questions are asked live, so answers vary between runs: look at the
images before committing them.

Needs: pip install -r requirements-dev.txt, then once
`python -m playwright install chromium`; ffmpeg for the GIF.
"""

import argparse
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from playwright.sync_api import Page, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "assets" / "screenshots"
GIF = ROOT / "docs" / "assets" / "quarry.gif"

URL = os.environ.get("QUARRY_URL", "http://127.0.0.1:8765").rstrip("/")
USER = os.environ.get("QUARRY_SHOT_USER", "")
PASSWORD = os.environ.get("QUARRY_SHOT_PASSWORD", "")
TABLE_Q = os.environ.get(
    "QUARRY_SHOT_TABLE_Q",
    "Who are the 10 customers with the highest total order value in the Snowflake "
    "TPC-H sample? Show their name, nation and total.")
CHART_Q = os.environ.get(
    "QUARRY_SHOT_CHART_Q",
    "Chart the number of orders per year in the Snowflake TPC-H sample.")
FINDER_SEARCH = os.environ.get("QUARRY_SHOT_SEARCH", "customer")

WRITE = os.environ.get("QUARRY_SHOT_WRITE", "") == "1"
UPLOAD_FILE = ROOT / "scripts" / "fixtures" / "supplier_prices_2027.xlsx"
UPLOAD_Q = ("What's our margin on each product if we bought at the supplier prices "
            "in the uploaded file? Compare with the current Demo prices.")
WRITE_QS = [
    "Set each Demo product's price to its list_price_2027 from the uploaded file.",
    "Copy every Demo product into the Warehouse products table, with the category "
    "name instead of its id.",
]

VIEWPORT = {"width": 1440, "height": 900}
ANSWER_TIMEOUT_MS = 300_000

# Blur anything that can carry a host, account or project ID.
REDACT_CSS = """
.admin-ds-host-label, .admin-ds-test-err, .admin-ds-status.bad, .audit-td-session {
  filter: blur(5px) !important;
}
"""

SHOTS = ["home", "finder-table", "chat-table", "chat-chart", "direct-sql",
         "chat-upload", "chat-write", "datasources", "users", "audit"]


def log(msg: str) -> None:
    print(f"  {msg}", flush=True)


def shot(page: Page, name: str, only: set[str]) -> None:
    if only and name not in only:
        return
    page.mouse.move(VIEWPORT["width"] - 5, VIEWPORT["height"] - 5)   # no hover effects
    page.wait_for_timeout(400)          # let transitions settle
    path = OUT / f"{name}.png"
    page.screenshot(path=str(path))
    log(f"{name}.png")


def sign_in(page: Page) -> None:
    page.fill('input[autocomplete="username"]', USER)
    page.fill('input[autocomplete="current-password"]', PASSWORD)
    page.click("#login-btn")
    try:
        page.wait_for_selector(".sidebar-footer", timeout=15_000)
    except Exception:
        sys.exit(f"Sign-in failed for {USER!r} at {URL}: check QUARRY_SHOT_USER/QUARRY_SHOT_PASSWORD.")
    role = page.evaluate("() => AppStore.store.authRole")
    if role != "admin":
        log(f"note: {USER!r} is not an admin, so the Data Sources and Users shots are skipped")


def ask(page: Page, question: str) -> bool:
    """Send a question and wait for the answer. False if it failed or timed out."""
    page.fill("textarea", question)
    page.click("#send")
    return ask_wait(page)


CREATED: list[str] = []      # chats this run made; deleted at the end


def new_chat(page: Page) -> None:
    remember_chat(page)
    page.evaluate("() => AppStore.newChat()")
    page.wait_for_timeout(500)


def remember_chat(page: Page) -> None:
    sid = page.evaluate("() => AppStore.store.currentSession")
    if sid and sid not in CREATED:
        CREATED.append(sid)


def delete_chats(page: Page) -> None:
    """Leave the instance as it was: remove the chats this run created."""
    remember_chat(page)
    for sid in CREATED:
        page.evaluate("""(id) => fetch('/api/session', {method: 'DELETE', credentials: 'same-origin',
                          headers: {'Content-Type': 'application/json'}, body: JSON.stringify({session: id})})""", sid)
    if CREATED:
        log(f"deleted the {len(CREATED)} chat(s) this run created")
    CREATED.clear()


def take_screenshots(only: set[str]) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport=VIEWPORT, device_scale_factor=2)
        ctx.add_init_script(f"document.addEventListener('DOMContentLoaded', () => {{"
                            f" const s = document.createElement('style'); s.textContent = {REDACT_CSS!r};"
                            f" document.head.appendChild(s); }});")
        page = ctx.new_page()
        page.goto(URL + "/")
        page.wait_for_selector("#login-btn")
        sign_in(page)
        is_admin = page.evaluate("() => AppStore.store.authRole") == "admin"
        new_chat(page)

        # The empty chat shows the table finder: sources and their schemas.
        page.wait_for_selector(".tf-count", timeout=60_000)
        page.wait_for_timeout(1500)
        shot(page, "home", only)

        page.fill(".tf-search input", FINDER_SEARCH)
        page.wait_for_selector(".tf-row", timeout=30_000)
        page.click(".tf-row >> nth=0")
        try:
            page.wait_for_selector(".tf-cols .tf-col-name", timeout=60_000)   # its columns
        except Exception:
            log("warning: the table shows no columns (finder-table will lack them)")
        page.wait_for_selector(".tf-action-primary")
        page.click(".tf-action-primary")              # preview the first rows
        page.wait_for_function("() => AppStore.store.dataPane.visible", timeout=120_000)
        page.wait_for_timeout(1000)
        shot(page, "finder-table", only)

        if not only or only & {"chat-table", "direct-sql"}:
            new_chat(page)
            log("asking: " + TABLE_Q)
            if ask(page, TABLE_Q):
                shot(page, "chat-table", only)
                if not only or "direct-sql" in only:
                    # The SQL editor, open on the agent's query (a run closes it).
                    page.evaluate("() => document.querySelector('.sql-inspector').open = true")
                    page.click(".sql-edit-btn")
                    page.wait_for_selector(".sql-edit-textarea")
                    page.evaluate("() => { const t = document.querySelector('.sql-edit-textarea');"
                                  " t.blur(); t.scrollTop = 0; }")
                    shot(page, "direct-sql", only)
                    page.click(".sql-cancel-btn")
            else:
                log("no result for the table question: chat-table and direct-sql skipped")

        if not only or "chat-chart" in only:
            new_chat(page)
            log("asking: " + CHART_Q)
            if ask(page, CHART_Q) and page.locator(".data-tab", has_text="Chart").count():
                page.click(".data-tab >> text=Chart")
                page.wait_for_timeout(1200)               # chart animation
                shot(page, "chat-chart", only)
            else:
                log("no chart for the chart question: chat-chart skipped")

        if WRITE and (not only or only & {"chat-upload", "chat-write"}):
            write_shots(page, only)

        if is_admin:
            new_chat(page)                                # a quiet background
            page.evaluate("() => { AppStore.store.dataPane.visible = false; }")
            page.click('button[title="Data sources"]')
            page.wait_for_selector(".admin-ds-row", timeout=15_000)
            page.wait_for_timeout(2500)                   # statuses settle
            shot(page, "datasources", only)
            page.keyboard.press("Escape")
            page.evaluate("() => { AppStore.store.datasourcesOpen = false; }")

            page.click('button[title="Users"]')
            page.wait_for_selector(".admin-box tbody tr", timeout=15_000)
            shot(page, "users", only)
            page.evaluate("() => { AppStore.store.usersOpen = false; }")

            if not only or "audit" in only:
                audit_shot(page, only)

        delete_chats(page)
        browser.close()


def write_shots(page: Page, only: set[str]) -> None:
    """Upload an Excel file and ask about it (chat-upload), then update a
    source from it and copy rows to another source (chat-write)."""
    new_chat(page)
    page.set_input_files('input[type="file"]', str(UPLOAD_FILE))
    try:
        page.wait_for_selector(".upload-done", timeout=60_000)
    except Exception:
        log("the upload failed: chat-upload and chat-write skipped")
        return
    log("asking: " + UPLOAD_Q)
    if not ask(page, UPLOAD_Q):
        log("no result for the upload question: chat-upload and chat-write skipped")
        return
    shot(page, "chat-upload", only)
    for q in WRITE_QS:
        log("asking: " + q)
        if not ask(page, q):
            log("no result: chat-write skipped")
            return
    shot(page, "chat-write", only)


def audit_shot(page: Page, only: set[str]) -> None:
    """The audit log, filtered to the screenshot user (the queries this run
    and earlier runs made), with the newest successful agent query (one with
    a session; the finder's preview has none) expanded."""
    page.click('button[title="Audit log"]')
    page.wait_for_selector(".audit-filters", timeout=15_000)
    page.fill(".audit-filter-input >> nth=0", USER)
    page.press(".audit-filter-input >> nth=0", "Enter")
    page.wait_for_timeout(300)
    page.wait_for_function("() => !document.querySelector('.audit-loading')", timeout=15_000)
    users = set(page.locator(".audit-row td:nth-child(2)").all_inner_texts())
    if not users:
        log(f"no audit entries for {USER!r}: audit skipped")
    elif users != {USER}:
        # Never publish another user's queries (an old server may ignore a name filter).
        log(f"the audit filter showed other users ({len(users)}): audit skipped")
    else:
        ok = page.locator(".audit-row:not(.audit-row-fail)").filter(
            has_not=page.locator(".audit-td-session", has_text="—"))
        if not ok.count():
            ok = page.locator(".audit-row:not(.audit-row-fail)")
        if ok.count():
            ok.first.click()
            page.wait_for_selector(".audit-expand-panel")
        shot(page, "audit", only)
    page.evaluate("() => { AppStore.store.auditOpen = false; }")


def record_gif() -> None:
    """Question → answer → chart, with the wait for the answer sped up."""
    if not shutil.which("ffmpeg"):
        log("ffmpeg not found: GIF skipped")
        return
    tmp = Path(tempfile.mkdtemp(prefix="quarry-gif-"))
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 1280, "height": 800},
                                  record_video_dir=str(tmp),
                                  record_video_size={"width": 1280, "height": 800})
        page = ctx.new_page()
        t0 = time.monotonic()
        page.goto(URL + "/")
        page.wait_for_selector("#login-btn")
        sign_in(page)
        new_chat(page)
        page.wait_for_selector(".tf-count", timeout=60_000)
        page.wait_for_timeout(1000)
        t_start = time.monotonic() - t0

        page.click("textarea")
        page.type("textarea", CHART_Q, delay=35)
        page.wait_for_timeout(400)
        page.click("#send")
        t_sent = time.monotonic() - t0
        log("recording: " + CHART_Q)
        ok = ask_wait(page)
        t_answered = time.monotonic() - t0
        if ok and page.locator(".data-tab", has_text="Chart").count():
            page.wait_for_timeout(1500)
            page.click(".data-tab >> text=Chart")
            page.wait_for_timeout(3500)
        else:
            page.wait_for_timeout(2000)
        t_end = time.monotonic() - t0
        delete_chats(page)
        video = page.video.path()
        ctx.close()
        browser.close()

    if not ok:
        log("no answer: GIF skipped")
        return
    wait = max(t_answered - t_sent, 0.1)
    fast = max(wait / 3.0, 1.0)                     # the wait plays in ~3 s
    filt = (
        f"[0:v]trim={t_start:.2f}:{t_sent:.2f},setpts=PTS-STARTPTS[a];"
        f"[0:v]trim={t_sent:.2f}:{t_answered:.2f},setpts=(PTS-STARTPTS)/{fast:.2f}[b];"
        f"[0:v]trim={t_answered:.2f}:{t_end:.2f},setpts=PTS-STARTPTS[c];"
        "[a][b][c]concat=n=3:v=1[v];"
        "[v]fps=12,scale=960:-1:flags=lanczos,split[s0][s1];"
        "[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4"
    )
    GIF.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", video,
                    "-filter_complex", filt, str(GIF)], check=True)
    shutil.rmtree(tmp, ignore_errors=True)
    log(f"{GIF.relative_to(ROOT)} ({GIF.stat().st_size // 1024} KB)")


def ask_wait(page: Page) -> bool:
    """Wait for the answer to a question just sent; True if it shows a result."""
    try:
        page.wait_for_function("() => AppStore.store.busy === true", timeout=10_000)
    except Exception:
        pass                                        # already finished
    try:
        page.wait_for_function("() => AppStore.store.busy === false", timeout=ANSWER_TIMEOUT_MS)
    except Exception:
        log("the answer took too long")
        return False
    page.wait_for_timeout(800)
    return page.evaluate("() => !!AppStore.store.dataPane.visible")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", nargs="*", choices=SHOTS, default=[], help="take only these screenshots")
    ap.add_argument("--no-gif", action="store_true", help="skip the GIF")
    ap.add_argument("--gif-only", action="store_true", help="only the GIF")
    args = ap.parse_args()
    if not USER or not PASSWORD:
        sys.exit("Set QUARRY_SHOT_USER and QUARRY_SHOT_PASSWORD (an admin login on the running app).")

    print(f"Quarry at {URL}, as {USER}")
    if not args.gif_only:
        take_screenshots(set(args.only))
    if not args.no_gif and not args.only:
        record_gif()


if __name__ == "__main__":
    main()
