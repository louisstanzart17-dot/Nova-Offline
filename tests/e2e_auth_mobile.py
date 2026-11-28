"""E2E: login dengan kode sandi + tampilan HP. Jalankan server uji di port 8766 dengan NOVA_PASSCODE=rahasia dan 8765 tanpa sandi."""
import sys
from playwright.sync_api import sync_playwright
res = []
def check(n, c): res.append(bool(c)); print(("PASS " if c else "FAIL ") + n)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    errs = []
    pg = b.new_page(viewport={"width": 1280, "height": 800}); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8766"); pg.wait_for_selector("#login.on", timeout=6000)
    check("layar login muncul saat kode sandi aktif", True)
    pg.fill("#pass", "salah"); pg.click("#loginform button"); pg.wait_for_timeout(600); check("kode salah ditolak", "salah" in pg.inner_text("#loginerr").lower())
    pg.fill("#pass", "rahasia"); pg.click("#loginform button"); pg.wait_for_selector("#main .card", timeout=6000); pg.wait_for_timeout(500)
    check("kode benar masuk ke beranda", "Selamat" in pg.inner_text("#main") and not pg.locator("#login.on").count())
    check("token tersimpan", len(pg.evaluate("localStorage.getItem('nova-token')") or "") > 20)
    pg.reload(); pg.wait_for_selector("#main .card"); check("tetap masuk setelah reload", "Selamat" in pg.inner_text("#main"))
    pg.evaluate("localStorage.setItem('nova-token','palsu.palsu')"); pg.reload(); pg.wait_for_selector("#login.on", timeout=6000); check("token palsu kembali ke login", True)
    # HP
    m = b.new_page(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True); m.on("pageerror", lambda e: errs.append(str(e)))
    m.goto("http://localhost:8765"); m.wait_for_selector("#main .card"); m.wait_for_timeout(600)
    check("bottom nav terlihat di HP", m.locator("#bottomnav").is_visible() and not m.locator("#side").is_visible())
    for v in ["calendar", "journal", "finance", "goals", "academic", "settings"]:
        m.click(f'#bottomnav [data-v={v}]'); m.wait_for_timeout(800)
    check("navigasi bawah berpindah halaman", "Pengaturan" in m.inner_text("#main"))
    m.click("#btn-assist"); m.wait_for_timeout(400); check("panel asisten terbuka sebagai laci", m.locator("#assist.open").count() == 1)
    m.fill("#cin", "tadi makan siang 20 ribu"); m.press("#cin", "Enter"); m.wait_for_timeout(1200); check("chat di HP berfungsi", "Done!" in m.inner_text("#chatlog"))
    w = m.evaluate("document.documentElement.scrollWidth"); check("tidak ada scroll horizontal di HP", w <= 392)
    b.close()
print("error halaman:", errs); sys.exit(0 if all(res) and not errs else 1)
