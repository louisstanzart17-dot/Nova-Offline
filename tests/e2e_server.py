"""Server uji end-to-end: Gemini diganti pemeran berbasis aturan (tanpa jaringan). BUKAN untuk produksi."""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from backend.db import SQLiteStore
from backend.main import create_app
from backend.gemini import fc, say
from backend.schedule import today_str, add_days


class RuleLLM:
    configured = True
    model = "rule-llm-test"

    def generate(self, contents, system, tools):
        last = contents[-1]
        fr = [p["functionResponse"] for p in last["parts"] if "functionResponse" in p]
        if fr:
            r = fr[0]["response"]["result"]
            if r.get("ok"):
                if "expense" in r:
                    return say(f"Done! Pengeluaran Rp{r['expense']['amount']:,}".replace(",", ".") + " sudah masuk ke kategori makanan.")
                if "task" in r:
                    return say(f"Done! '{r['task']['title']}' sudah masuk jadwal.")
                if "entry" in r:
                    return say("Jurnal sudah kutulis ya ♡")
                return say("Sudah beres!")
            if r.get("conflicts"):
                return say("Jadwalnya bentrok. Tetap dimasukkan?")
            return say("Maaf: " + str(r.get("error")))
        text = last["parts"][0]["text"].lower()
        m = re.search(r"(\d+)\s*ribu", text)
        if "makan" in text and m:
            return fc("add_expense", amount=int(m.group(1)) * 1000, category="Food", description="makan", date=today_str())
        m = re.search(r"besok jam (\d+)", text)
        if m:
            return fc("create_task", title="Les kimia", date=add_days(today_str(), 1), time=f"{int(m.group(1)):02d}:00", minutes=60)
        if "jurnal" in text:
            return fc("create_journal_entry", date=add_days(today_str(), -1), title="Dari NOVI", text="Hari ini aku belajar bareng NOVI.")
        return say("Halo! Aku NOVI ♡")


app = create_app(SQLiteStore(os.path.join(os.environ.get("DATA_DIR", "/tmp/nova-e2e"), "e2e.db")), RuleLLM())
