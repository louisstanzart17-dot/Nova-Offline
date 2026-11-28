"""Uji e2e mode offline (Playwright + Chrome): hanya file statis (tanpa backend); Gemini dipalsukan dengan jawaban terskrip.
Jalankan:  python tests/offline/e2e_offline.py"""
import base64, json, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 8766
BASE = f"http://localhost:{PORT}/"
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFklEQVR42mP8z8Dwn4EIwDiqkL4KAcT9GO0U4BxoAAAAAElFTkSuQmCC")
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", str(ROOT / "frontend")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
errors, external, gem_calls, results = [], [], [], []


def check(name, ok, extra=""):
    results.append(ok); print(("✓" if ok else "✗"), name, extra)


def gemini(route):
    req = route.request; body = json.loads(req.post_data or "{}"); gem_calls.append({"headers": req.headers, "body": body, "url": req.url})
    last = body["contents"][-1]["parts"][0]
    if "functionResponse" in last:
        res = last["functionResponse"]["response"]["result"]
        txt = "Sudah kucatat ya ♡" if res.get("ok") else "Gagal: " + str(res.get("error"))
        out = {"candidates": [{"content": {"role": "model", "parts": [{"text": txt}]}}]}
    elif "Balas hanya dengan kata" in json.dumps(body["contents"]):
        out = {"candidates": [{"content": {"role": "model", "parts": [{"text": "OK"}]}}]}
    else:
        out = {"candidates": [{"content": {"role": "model", "parts": [{"functionCall": {"name": "add_expense", "args": {"amount": 15000, "category": "Food", "description": "makan siang"}}, "thoughtSignature": "SIG123"}]}}]}
    route.fulfill(status=200, content_type="application/json", body=json.dumps(out), headers={"access-control-allow-origin": "*"})


try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = b.new_context(viewport={"width": 412, "height": 860}, service_workers="block")
        pg = ctx.new_page()
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errors.append("pageerror " + str(e)))
        pg.on("request", lambda r: external.append(r.url) if not r.url.startswith(BASE) and not r.url.startswith("blob:") and not r.url.startswith("data:") else None)
        ctx.route("https://generativelanguage.googleapis.com/**", gemini)
        pg.goto(BASE); pg.wait_for_selector("#main .card", timeout=10000); pg.wait_for_timeout(600)
        h = pg.evaluate("N.get('/health')")
        check("mode offline aktif, tanpa server", pg.evaluate("N.local()") and h["auth_required"] is False, h["storage"])
        check("tidak ada layar login", pg.evaluate("document.querySelector('#login') ? getComputedStyle(document.querySelector('#login')).display : 'none'") in ("none",) or not pg.is_visible("#login"))
        for v in ["home", "calendar", "journal", "finance", "goals", "academic", "insights", "settings"]:
            pg.evaluate(f"N.go('{v}')"); pg.wait_for_timeout(700)
            pg.screenshot(path=f"/tmp/shots/off_{v}.png")
        check("semua halaman terbuka tanpa error", not errors, str(errors[:3]))
        check("tidak ada permintaan keluar (font & lainnya dari dalam aplikasi)", not external, str(external[:3]))
        fonts = pg.evaluate("Promise.all(['Mali','Caveat','Zen Maru Gothic'].map(f=>document.fonts.load('16px \"'+f+'\"').then(r=>r.length)))")
        check("font bawaan termuat", all(x > 0 for x in fonts), str(fonts))

        # --- CRUD & aturan 409 lewat lapisan API yang sama dengan tampilan
        pg.evaluate("N.post('/tasks',{title:'PR Fisika',date:'2026-12-01',time:'16:00',minutes:60,kind:'assignment'})")
        t = pg.evaluate("N.get('/tasks')")
        check("tugas tersimpan", len(t) == 1 and t[0]["title"] == "PR Fisika")
        bad = pg.evaluate("N.post('/tasks',{title:''}).then(()=>'ok',e=>e.status+':'+e.message)")
        check("data tidak valid ditolak (422)", str(bad).startswith("422"), str(bad))
        pg.evaluate("N.post('/budgets',{month:'2026-11',spending_budget:400000,savings_allocation:100000,flexible_budget:75000})")
        dup = pg.evaluate("N.post('/budgets',{month:'2026-11',spending_budget:1}).then(()=>'ok',e=>e.status)")
        check("budget ganda ditolak (409)", dup == 409)

        # --- Jurnal + foto: simpan -> reload -> gambar tetap ada
        pg.evaluate("N.go('journal')"); pg.wait_for_timeout(500)
        entry = pg.evaluate("N.post('/journal-entries',{date:'2026-11-28',title:'Uji',mood:'senang'})")
        pg.evaluate("N.go('journal',{date:'2026-11-28'})"); pg.wait_for_selector("canvas", timeout=8000); pg.wait_for_timeout(1000)
        b64 = base64.b64encode(PNG).decode()
        pg.evaluate("""async b64 => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i);
            await N.jFiles([new File([u], 'foto.png', {type:'image/png'})]); await N.jSave(); }""", b64)
        pg.wait_for_timeout(800)
        pgs = pg.evaluate("N.get('/journal-pages?entry_id=%s')" % entry["id"])
        srcs = [o["src"] for o in pgs[0]["canvas"].get("objects", []) if o.get("type") == "image"]
        check("foto tersimpan sebagai /api/files/… (bukan alamat blob)", len(srcs) == 1 and srcs[0].startswith("/api/files/"), str(srcs))
        pg.reload(); pg.wait_for_selector("#main .card", timeout=10000); pg.wait_for_timeout(500)
        pg.evaluate("N.go('journal',{date:'2026-11-28'})"); pg.wait_for_selector("canvas", timeout=8000); pg.wait_for_timeout(1500)
        info = pg.evaluate("""(() => { try { const objs = (N.J && N.J.cv ? N.J.cv.getObjects() : []); return objs.filter(o => o.type==='image').map(o => ({w: o.getElement().naturalWidth, src: o.getSrc().slice(0,12)})); } catch (e) { return 'err ' + e.message; } })()""")
        check("foto tampil lagi setelah aplikasi dibuka ulang", isinstance(info, list) and len(info) == 1 and info[0]["w"] > 0, str(info))
        pg.screenshot(path="/tmp/shots/off_journal_img.png")

        # --- Chat Gemini (terskrip)
        pg.evaluate("localStorage.setItem('nova-gemini-key','AIzaFAKE-KEY')")
        pg.evaluate("N.go('home')"); pg.wait_for_timeout(300)
        pg.evaluate("document.querySelector('#btn-assist').click()"); pg.fill("#cin", "tadi aku makan siang 15 ribu")
        pg.press("#cin", "Enter"); pg.wait_for_timeout(1800)
        log = pg.inner_text("#chatlog")
        check("balasan NOVI tampil", "Sudah kucatat" in log, log[-120:])
        s = pg.evaluate("N.get('/finance/summary')")
        check("pengeluaran Rp15.000 tercatat lewat fungsi", s["expense"] == 15000, str(s.get("expense")))
        c = gem_calls[0]
        check("permintaan Gemini: kunci di header, 18 fungsi, instruksi sistem", c["headers"].get("x-goog-api-key") == "AIzaFAKE-KEY" and len(c["body"]["tools"][0]["functionDeclarations"]) == 18 and "NOVI" in c["body"]["systemInstruction"]["parts"][0]["text"] and "key=" not in c["url"])
        second = gem_calls[1]["body"]["contents"]
        check("thoughtSignature dikembalikan apa adanya", second[-2]["parts"][0].get("thoughtSignature") == "SIG123")
        r = pg.evaluate("N.post('/gemini/check',{})")
        check("tes koneksi Gemini", r["ok"] is True, str(r))

        # --- Ekspor / hapus / impor
        dump = pg.evaluate("NovaLocal.exportAll()")
        check("ekspor memuat data & foto", len(dump["expense_transactions"]) == 1 and len(dump["_files"]) == 1)
        pg.evaluate("(async()=>{ for (const c of NovaLocal.COLLECTIONS) for (const d of NovaLocal.store.list(c)) NovaLocal.store.delete(c, d.id); })()")
        n0 = pg.evaluate("NovaLocal.store.list('expense_transactions').length")
        r = pg.evaluate("NovaLocal.importAll(%s)" % json.dumps(dump))
        n1 = pg.evaluate("NovaLocal.store.list('expense_transactions').length")
        check("impor memulihkan data", n0 == 0 and n1 == 1 and r["ok"], str(r))
        pg.reload(); pg.wait_for_selector("#main .card", timeout=10000); pg.wait_for_timeout(500)
        check("data bertahan setelah ditutup & dibuka lagi", pg.evaluate("NovaLocal.store.list('expense_transactions').length") == 1 and pg.evaluate("NovaLocal.store.list('tasks').length") == 1)
        pg.evaluate("N.go('settings')"); pg.wait_for_timeout(600); pg.screenshot(path="/tmp/shots/off_settings.png")
        check("kartu Gemini ada di Pengaturan", "Kunci API Gemini" in pg.inner_text("#main"))
        check("tidak ada error konsol sepanjang uji", not [e for e in errors], str(errors[:3]))
        b.close()
finally:
    srv.terminate()
print(f"\n{sum(results)}/{len(results)} lulus"); sys.exit(0 if all(results) else 1)
