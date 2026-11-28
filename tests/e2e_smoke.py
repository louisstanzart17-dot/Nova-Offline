"""Uji e2e (Playwright): memuat setiap halaman dan mencatat error konsol."""
import sys
from playwright.sync_api import sync_playwright
BASE = "http://localhost:8765"
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    pg = b.new_page(viewport={"width": 1440, "height": 900})
    pg.on("console", lambda m: errors.append(("console", m.text)) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errors.append(("pageerror", str(e))))
    pg.goto(BASE); pg.wait_for_selector("#main .card", timeout=8000); pg.wait_for_timeout(700)
    for v in ["home", "calendar", "journal", "finance", "goals", "academic", "insights", "settings"]:
        pg.click(f'#side [data-v="{v}"]'); pg.wait_for_timeout(900)
        pg.screenshot(path=f"/tmp/shots/{v}.png")
        print(v, "ok", len(pg.inner_text("#main")))
    b.close()
print("ERRORS:", errors)
