"""E2E: alur nyata di browser — tugas, kalender, keuangan, chat, jurnal (gambar, teks, foto, stiker), persistensi."""
import json, sys, urllib.request
from playwright.sync_api import sync_playwright
BASE = "http://localhost:8765"
errors, results = [], []
def api(path):
    return json.loads(urllib.request.urlopen(BASE + "/api" + path).read())
def check(name, cond, extra=""):
    results.append((name, bool(cond))); print(("PASS " if cond else "FAIL ") + name, extra)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
    pg = ctx.new_page()
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" and "404" not in m.text else None)
    pg.on("pageerror", lambda e: errors.append("PAGEERROR " + str(e)))
    pg.goto(BASE); pg.wait_for_selector("#main .card"); pg.wait_for_timeout(500)
    today = pg.evaluate("today()"); tm = pg.evaluate("addDays(today(),1)")

    # --- tugas lewat modal ---
    pg.click("#assist [data-act=qTask]"); pg.fill("#tf [name=title]", "PR Akuntansi bab 3"); pg.fill("#tf [name=date]", today); pg.fill("#tf [name=time]", "16:00")
    pg.click("#tf button[type=submit]"); pg.wait_for_timeout(600)
    t = api("/tasks"); check("tugas tersimpan di DB", len(t) == 1 and t[0]["title"] == "PR Akuntansi bab 3")
    # --- bentrok: tugas lain di jam sama harus ditanya ---
    pg.click("#assist [data-act=qTask]"); pg.fill("#tf [name=title]", "Nonton"); pg.fill("#tf [name=date]", today); pg.fill("#tf [name=time]", "16:30")
    pg.click("#tf button[type=submit]"); pg.wait_for_timeout(600)
    check("bentrok memunculkan konfirmasi", "Bentrok" in pg.inner_text("#modal") or "bentrok" in pg.inner_text("#modal").lower())
    pg.click("#cn"); pg.wait_for_timeout(200); pg.keyboard.press("Escape")
    check("tugas bentrok tidak tersimpan", len(api("/tasks")) == 1)
    # --- kalender menyorot otomatis ---
    pg.click('#side [data-v=calendar]'); pg.wait_for_timeout(800)
    cell = pg.locator(f'.cell[data-d="{today}"]'); check("kalender menyorot tanggal ber-data", "PR Akuntansi" in cell.inner_text())
    other = pg.locator('.cell[data-d="2026-11-10"]'); check("tanggal kosong tidak disorot", other.inner_text().strip() == "10")
    pg.click(f'.cell[data-d="{today}"]'); check("panel harian terbuka", "PR Akuntansi" in pg.inner_text("#daypanel"))
    pg.screenshot(path="/tmp/shots/f-calendar.png")
    # --- keuangan lewat modal ---
    pg.click('#side [data-v=finance]'); pg.wait_for_timeout(500); pg.click("[data-act=finAdd][data-k=income]"); pg.fill("#xf [name=amount]", "500000"); pg.select_option("#xf [name=category]", "Allowance"); pg.click("#xf button[type=submit]"); pg.wait_for_timeout(500)
    pg.click("[data-act=finAdd][data-k=expense]"); pg.fill("#xf [name=amount]", "25000"); pg.select_option("#xf [name=category]", "Food"); pg.fill("#xf [name=description]", "bakso"); pg.click("#xf button[type=submit]"); pg.wait_for_timeout(600)
    s = api("/finance/summary"); check("hitungan keuangan benar", (s["income"], s["expense"], s["available_balance"]) == (500000, 25000, 475000), s["available_balance"])
    check("UI menampilkan saldo", "Rp475.000" in pg.inner_text("#main"))
    pg.click('[data-act=finTab][data-t=charts]'); pg.wait_for_timeout(900)
    check("3 grafik Chart.js tergambar", pg.evaluate("[...document.querySelectorAll('#main canvas')].filter(c=>c._c).length") == 3)
    pg.screenshot(path="/tmp/shots/f-finance.png")
    # --- reward ---
    pg.click('[data-act=finTab][data-t=reward]'); pg.wait_for_timeout(400); pg.click("[data-act=wlEdit]"); pg.fill("#wf [name=name]", "Headphone"); pg.fill("#wf [name=price]", "9000000"); pg.click("#wf button[type=submit]"); pg.wait_for_timeout(500)
    pg.click("[data-act=wlEval]"); pg.wait_for_timeout(700)
    check("evaluasi reward memakai data nyata", "Tabung lebih banyak" in pg.inner_text("#main") and "keputusan" in pg.inner_text("#main").lower())
    pg.screenshot(path="/tmp/shots/f-reward.png")
    # --- chat (Gemini diganti RuleLLM di server uji) ---
    pg.fill("#cin", "tadi makan siang 15 ribu"); pg.press("#cin", "Enter"); pg.wait_for_timeout(1200)
    exp = api("/expense-transactions"); check("chat mencatat ke DB", any(e["amount"] == 15000 for e in exp))
    check("balasan 'Done' muncul setelah DB ok", "Done!" in pg.inner_text("#chatlog") and "✓ Pengeluaran Rp15.000" in pg.inner_text("#chatlog"))
    pg.fill("#cin", "besok jam 9 les kimia"); pg.press("#cin", "Enter"); pg.wait_for_timeout(1200)
    check("chat membuat tugas besok", any(x["title"] == "Les kimia" and x["date"] == tm for x in api("/tasks")))

    # --- jurnal ---
    pg.click("#assist [data-act=qJournal]"); pg.wait_for_selector("#stage canvas.upper-canvas", timeout=6000); pg.wait_for_timeout(800)
    pg.click("#t-text"); pg.wait_for_timeout(300)
    pg.keyboard.type("Hari ini aku belajar akuntansi"); pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    n_text = pg.evaluate("N.J.cv.getObjects().filter(o=>o.type==='textbox').length"); check("teks ditambahkan ke kanvas", n_text == 1 and pg.evaluate("N.J.cv.getObjects()[0].text") == "Hari ini aku belajar akuntansi")
    check("kanvas diskalakan agar muat", pg.evaluate("N.J.cv.upperCanvasEl.getBoundingClientRect().width") < 830)
    box = pg.locator("#stage canvas.upper-canvas").bounding_box()
    pg.click("#t-pen"); pg.mouse.move(box["x"] + 60, box["y"] + 250); pg.mouse.down()
    for i in range(1, 25): pg.mouse.move(box["x"] + 60 + i * 8, box["y"] + 250 + (i % 6) * 12)
    pg.mouse.up(); pg.wait_for_timeout(300)
    check("coretan pena tergambar", pg.evaluate("N.J.cv.getObjects().filter(o=>o.type==='path').length") == 1)
    pg.click("#t-select")
    pg.click("#t-sticker"); pg.wait_for_selector(".palette button"); pg.click(".palette button >> nth=1"); pg.wait_for_timeout(700)
    check("stiker ditambahkan", pg.evaluate("N.J.cv.getObjects().filter(o=>o.type==='image').length") == 1)
    pg.set_input_files("#c-photo", "/tmp/test-photo.png"); pg.wait_for_timeout(1500)
    check("foto terunggah ke server", len(api("/journal-assets")) == 1)
    check("foto masuk kanvas", pg.evaluate("N.J.cv.getObjects().filter(o=>o.type==='image').length") == 2)
    pg.click("#t-bg"); pg.click(".palette button >> nth=1"); pg.wait_for_timeout(300)
    pg.wait_for_function("document.querySelector('#jstat').textContent.includes('Tersimpan')", timeout=8000)
    pg.screenshot(path="/tmp/shots/f-journal.png")
    page = api("/journal-pages")[0]; objs = page["canvas"]["objects"]
    check("autosave: isi kanvas ada di DB", len(objs) == 4 and page["background"] == "dots", f"{[o['type'] for o in objs]} bg={page['background']}")
    check("autosave: thumbnail dibuat", page["thumbnail"].startswith("data:image/jpeg"))
    img_srcs = [o["src"] for o in objs if o["type"] == "image" and "/api/files/" in o["src"]]
    check("src foto disimpan relatif (tanpa token)", img_srcs and all(s.startswith("/api/files/") and "?t=" not in s for s in img_srcs), img_srcs)
    # undo/redo
    pg.click("#t-undo"); pg.wait_for_timeout(700); check("undo membatalkan latar", pg.evaluate("N.J.page.background") == "cream" and pg.evaluate("N.J.cv.getObjects().length") == 4)
    pg.click("#t-undo"); pg.wait_for_timeout(700); c1 = pg.evaluate("N.J.cv.getObjects().length"); check("undo menghapus objek terakhir", c1 == 3, c1)
    pg.click("#t-redo"); pg.wait_for_timeout(500); pg.click("#t-redo"); pg.wait_for_timeout(700); check("redo mengembalikan semuanya", pg.evaluate("N.J.cv.getObjects().length") == 4 and pg.evaluate("N.J.page.background") == "dots")
    pg.wait_for_function("document.querySelector('#jstat').textContent.includes('Tersimpan')", timeout=8000)
    # halaman kedua
    pg.click("[data-act=jAddPage]"); pg.wait_for_timeout(900); check("halaman kedua dibuat", len(api("/journal-pages")) == 2)
    # ekspor
    pg.click('#side [data-v=journal]'); pg.wait_for_selector("#stage canvas.upper-canvas"); pg.wait_for_timeout(900)
    with pg.expect_download(timeout=10000) as d: pg.click("[data-act=jPng]")
    check("ekspor PNG", d.value.suggested_filename.endswith(".png"))
    with pg.expect_download(timeout=20000) as d2: pg.click("[data-act=jPdf]")
    path = d2.value.path(); head = open(path, "rb").read(5); check("ekspor PDF valid", head == b"%PDF-" and d2.value.suggested_filename.endswith(".pdf"))
    # persistensi setelah reload
    pg.reload(); pg.wait_for_selector("#main .card"); pg.click('#side [data-v=journal]'); pg.wait_for_selector("#stage canvas.upper-canvas"); pg.wait_for_timeout(1500)
    check("setelah reload: objek jurnal kembali", pg.evaluate("N.J.cv.getObjects().length") == 4)
    check("setelah reload: foto termuat (bukan rusak)", pg.evaluate("N.J.cv.getObjects().filter(o=>o.type==='image').every(o=>o.getElement().naturalWidth>0)"))
    pg.screenshot(path="/tmp/shots/f-journal2.png")
    # pencarian jurnal berdasarkan isi teks
    pg.fill("#jsearch", "akuntansi"); pg.wait_for_timeout(300); check("cari jurnal lewat isi teks", pg.locator(".j-item").count() == 1)
    pg.fill("#jsearch", "zzzz"); pg.wait_for_timeout(300); check("cari tanpa hasil", pg.locator(".j-item").count() == 0)
    # chat menulis jurnal kemarin
    pg.fill("#cin", "tulis jurnal"); pg.press("#cin", "Enter"); pg.wait_for_timeout(1500)
    check("chat membuat jurnal di DB", len(api("/journal-entries")) == 2)
    # kalender: titik jurnal
    pg.click('#side [data-v=calendar]'); pg.wait_for_timeout(800); check("titik jurnal di kalender", pg.locator(f'.cell[data-d="{today}"] .jdot').count() == 1)
    # target + review
    pg.click('#side [data-v=goals]'); pg.wait_for_timeout(500); pg.click("[data-act=gAdd] >> nth=0"); pg.fill("#gf [name=title]", "Baca 10 halaman"); pg.click("#gf button[type=submit]"); pg.wait_for_timeout(600)
    pg.click(".cb >> nth=0"); pg.wait_for_timeout(600)
    g = api("/goals")[0]; check("target selesai tersimpan", g["done"] and g["progress"] == 100)
    pg.screenshot(path="/tmp/shots/f-goals.png")
    # akademik: tempel daftar ujian
    pg.click('#side [data-v=academic]'); pg.wait_for_timeout(500); pg.click("[data-act=exBulk]"); pg.fill("#bk textarea", "2026-11-30 08:00-09:30 Akuntansi\n2026-12-01 Matematika\nngawur"); pg.click("#bk button[type=submit]"); pg.wait_for_timeout(300)
    check("impor ujian menolak baris salah", "Format tidak dikenali" in pg.inner_text("#modal") and api("/examinations") == [])
    pg.fill("#bk textarea", "2026-11-30 08:00-09:30 Akuntansi\n2026-12-01 Matematika"); pg.click("#bk button[type=submit]"); pg.wait_for_timeout(900)
    ex = api("/examinations"); check("impor ujian: 2 data, belum terverifikasi", len(ex) == 2 and not any(e["verified"] for e in ex))
    plan = api("/notifications/plan?days=14")["notifications"]; check("notifikasi ujian ada & ditandai belum terverifikasi", any(n["title"] == "Ujian Akuntansi" and "belum terverifikasi" in n["body"] for n in plan))
    pg.screenshot(path="/tmp/shots/f-academic.png")
    pg.click('#side [data-v=insights]'); pg.wait_for_timeout(900); check("insight: 4 grafik", pg.evaluate("[...document.querySelectorAll('#main canvas')].filter(c=>c._c).length") == 4)
    pg.screenshot(path="/tmp/shots/f-insights.png")
    b.close()
bad = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(bad)}/{len(results)} lolos; error konsol: {errors}")
sys.exit(1 if bad or errors else 0)
