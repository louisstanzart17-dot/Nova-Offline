import io
from fastapi.testclient import TestClient
from backend.db import SQLiteStore
from backend.gemini import ScriptedLLM, fc, say, GeminiClient
from backend.main import create_app

def client(passcode="", llm=None):
    import os
    os.environ["NOVA_PASSCODE"] = passcode
    app = create_app(SQLiteStore(":memory:"), llm or ScriptedLLM([]))
    return TestClient(app)

def test_crud_persistence_and_validation():
    with client() as c:
        r = c.post("/api/tasks", json={"title": "PR", "date": "2026-12-01"}); assert r.status_code == 201
        tid = r.json()["id"]
        assert c.patch(f"/api/tasks/{tid}", json={"done": True}).json()["done"] is True
        assert c.get("/api/tasks?date=2026-12-01").json()[0]["title"] == "PR"
        assert c.post("/api/tasks", json={"title": "", "date": "x"}).status_code == 422
        assert c.post("/api/expense-transactions", json={"amount": -1, "date": "2026-11-01"}).status_code == 422
        assert c.delete(f"/api/tasks/{tid}").status_code == 200 and c.get(f"/api/tasks/{tid}").status_code == 404

def test_journal_unique_and_cascade():
    with client() as c:
        e = c.post("/api/journal-entries", json={"date": "2026-11-28", "title": "Hari ini"}).json()
        assert c.post("/api/journal-entries", json={"date": "2026-11-28"}).status_code == 409
        pages = c.get(f"/api/journal-pages?entry_id={e['id']}").json(); assert len(pages) == 1
        c.patch(f"/api/journal-pages/{pages[0]['id']}", json={"canvas": {"objects": [{"type": "i-text", "text": "hi"}]}})
        assert c.get(f"/api/journal-pages/{pages[0]['id']}").json()["canvas"]["objects"][0]["text"] == "hi"
        c.delete(f"/api/journal-entries/{e['id']}")
        assert c.get("/api/journal-pages").json() == []

def test_calendar_endpoint_and_seed():
    with client() as c:
        days = c.get("/api/calendar?start=2026-11-30&end=2026-12-12").json()["days"]
        assert "2026-11-30" in days and "2026-12-12" in days  # periode ujian + bimbel dari seed
        assert c.get("/api/calendar?start=2026-12-12&end=2026-11-30").status_code == 422

def test_auth_required_when_passcode_set():
    with client("rahasia") as c:
        assert c.get("/api/tasks").status_code == 401
        assert c.post("/api/login", json={"passcode": "salah"}).status_code == 401
        tok = c.post("/api/login", json={"passcode": "rahasia"}).json()["token"]
        assert c.get("/api/tasks", headers={"Authorization": f"Bearer {tok}"}).status_code == 200
        assert c.get("/api/tasks", headers={"Authorization": "Bearer palsu.palsu"}).status_code == 401
        assert c.get("/api/health").json()["auth_required"] is True
    import os; os.environ["NOVA_PASSCODE"] = ""

def test_login_throttle():
    with client("rahasia") as c:
        codes = [c.post("/api/login", json={"passcode": "x"}).status_code for _ in range(7)]
        assert codes[:5] == [401] * 5 and codes[5] == 429
    import os; os.environ["NOVA_PASSCODE"] = ""

def test_chat_endpoint_writes_db():
    llm = ScriptedLLM([fc("add_income", amount=50000, category="Allowance", date="2026-11-28"), say("Done! Pemasukan Rp50.000 tercatat.")])
    with client(llm=llm) as c:
        r = c.post("/api/chat", json={"message": "uang saku 50rb"}).json()
        assert r["actions"][0]["result"]["ok"]
        assert c.get("/api/finance/summary?month=2026-11").json()["income"] == 50000
        assert c.post("/api/chat", json={"message": "  "}).status_code == 422

def test_upload_validation_and_serving():
    png = b"\x89PNG\r\n\x1a\n" + b"0" * 50
    with client() as c:
        a = c.post("/api/upload", files={"file": ("a.png", io.BytesIO(png), "image/png")}).json()
        assert c.get(a["url"]).content == png
        assert c.post("/api/upload", files={"file": ("a.png", io.BytesIO(b"<script>alert(1)</script>"), "image/png")}).status_code == 415
        assert c.post("/api/upload", files={"file": ("big.png", io.BytesIO(b"\x89PNG\r\n\x1a\n" + b"0" * (9 * 1024 * 1024)), "image/png")}).status_code == 413
        assert c.get("/api/files/..%2Fnova.db").status_code in (404, 422)

def test_export_import_roundtrip():
    with client() as c:
        c.post("/api/expense-transactions", json={"amount": 12000, "category": "Food", "date": "2026-11-28"})
        dump = c.get("/api/export").json()
    with client() as c2:
        assert c2.post("/api/import", json=dump).json()["restored"] >= 1
        assert c2.get("/api/expense-transactions").json()[0]["amount"] == 12000

def test_notification_plan_dedup_and_settings():
    from datetime import datetime
    from backend import notify
    from backend.schedule import TZ
    st = SQLiteStore(":memory:")
    from backend import academic; academic.seed_academic(st)
    st.add("examinations", {"subject": "Akuntansi", "date": "2026-12-01", "start": "08:00", "end": "09:30", "room": "", "verified": False, "notes": ""})
    cur = datetime(2026, 11, 28, 10, 0, tzinfo=TZ)
    p1 = notify.build_plan(st, 14, cur); p2 = notify.build_plan(st, 14, cur)
    assert [n["id"] for n in p1["notifications"]] == [n["id"] for n in p2["notifications"]]
    ids = [n["id"] for n in p1["notifications"]]; assert len(ids) == len(set(ids))
    ex = [n for n in p1["notifications"] if n["title"] == "Ujian Akuntansi"][0]
    assert ex["at"].startswith("2026-12-01T07:00") and "belum terverifikasi" in ex["body"]
    assert any(n["kind"] == "tutoring" and n["at"].startswith("2026-11-30T16:30") for n in p1["notifications"])
    st.set("notification_settings", "me", {**notify.DEFAULTS, "tutoring": False})
    assert not [n for n in notify.build_plan(st, 14, cur)["notifications"] if n["kind"] == "tutoring"]
    st.set("notification_settings", "me", {**notify.DEFAULTS, "enabled": False})
    assert notify.build_plan(st, 14, cur)["count"] == 0

def test_study_plan_endpoint_proposal_then_save():
    with client() as c:
        body = {"subject": "Akuntansi", "total_minutes": 180, "date_from": "2026-12-14", "date_to": "2026-12-16"}
        p = c.post("/api/study-plan", json=body).json()
        assert p["needs_confirmation"] and c.get("/api/tasks").json() == []
        ok = c.post("/api/study-plan", json={**body, "confirmed": True}).json()
        assert ok["ok"] and len(c.get("/api/tasks").json()) == len(ok["created_task_ids"])

def test_gemini_check_endpoint_and_declarations_valid():
    from backend.tools import TOOL_DECLARATIONS
    for t in TOOL_DECLARATIONS:
        assert t["parameters"]["type"] == "object" and "required" not in t["parameters"] or t["parameters"]["required"]
    with client(llm=ScriptedLLM([say("OK")])) as c:
        r = c.post("/api/gemini/check").json()
        assert r["ok"] and r["reply"] == "OK"
    with client(llm=GeminiClient(api_key="")) as c:
        r = c.post("/api/gemini/check").json()
        assert r["ok"] is False and "GEMINI_API_KEY" in r["error"]
        assert c.post("/api/chat", json={"message": "hai"}).status_code == 502

def test_gemini_client_request_shape_and_fallback(monkeypatch):
    import httpx
    sent = []
    def fake_post(url, json=None, headers=None, timeout=None):
        sent.append((url, json, headers))
        if "gemini-3.5-flash" in url and len(sent) == 1:
            return httpx.Response(404, json={"error": {"message": "not found"}})
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": "hai", "thoughtSignature": "SIG"}]}}]})
    monkeypatch.setattr(httpx, "post", fake_post)
    from backend.tools import TOOL_DECLARATIONS
    g = GeminiClient(api_key="K")
    out = g.generate([{"role": "user", "parts": [{"text": "x"}]}], "sys", TOOL_DECLARATIONS)
    assert out["candidates"][0]["content"]["parts"][0]["text"] == "hai"
    url, body, hdr = sent[1]
    assert "gemini-3.6-flash" in url and hdr["x-goog-api-key"] == "K" and "key=" not in url  # kunci di header, bukan URL
    assert len(body["tools"][0]["functionDeclarations"]) == 18 and body["systemInstruction"]["parts"][0]["text"] == "sys"
    assert g.model == "gemini-3.6-flash"
