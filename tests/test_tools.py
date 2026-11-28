from backend.gemini import ScriptedLLM, fc, say, run_chat
from backend.tools import TOOL_DECLARATIONS, TOOL_NAMES

def test_all_required_tools_declared():
    required = {"create_task","update_task","delete_task","create_event","get_schedule","get_calendar_events","add_income",
                "add_expense","get_financial_summary","create_budget","create_journal_entry","update_journal_entry",
                "create_goal","complete_goal","create_study_plan","evaluate_reward","get_daily_recap"}
    assert required <= TOOL_NAMES

def test_task_crud_persists(tb, store):
    r = tb.create_task("Kerjakan PR Matematika", date="2026-12-01", time="16:00", subject="Matematika")
    assert r["ok"] and store.get("tasks", r["task"]["id"])
    u = tb.update_task(title_query="PR Matematika", done=True)
    assert u["ok"] and store.get("tasks", r["task"]["id"])["done"] is True

def test_delete_needs_confirmation(tb, store):
    t = tb.create_task("Hapus aku", date="2026-12-01")["task"]
    r = tb.delete_task(task_id=t["id"])
    assert r["ok"] is False and r["needs_confirmation"] and store.get("tasks", t["id"])
    assert tb.delete_task(task_id=t["id"], confirmed=True)["ok"]
    assert store.get("tasks", t["id"]) is None

def test_conflict_blocks_until_allowed(tb, store):
    tb.create_event("Bimbel", "2026-12-02", start="17:15", end="18:45", category="tutoring")
    r = tb.create_task("Nonton", date="2026-12-02", time="18:00", minutes=60)
    assert r["ok"] is False and r["conflicts"] and r["saved"] is False
    assert store.list("tasks") == []
    assert tb.create_task("Nonton", date="2026-12-02", time="18:00", allow_conflict=True)["ok"]
    assert tb.create_task("Baca", date="2026-12-02", time="19:00")["ok"]  # tidak bentrok

def test_invalid_data_rejected(tb, store):
    assert not tb.add_expense(amount=-5)["ok"]
    assert not tb.add_expense(amount=1000, category="Narkoba")["ok"]
    assert not tb.create_task("x", date="besok")["ok"]
    assert store.list("expense_transactions") == []

def test_ambiguous_match_asks(tb):
    tb.create_task("PR Fisika bab 1", date="2026-12-01"); tb.create_task("PR Fisika bab 2", date="2026-12-01")
    r = tb.update_task(title_query="PR Fisika", done=True)
    assert r["ok"] is False and len(r["candidates"]) == 2

def test_study_plan_confirm_and_no_overload(tb, store):
    tb.create_event("Bimbel", "2026-12-02", start="16:00", end="19:15", category="tutoring")
    p = tb.create_study_plan("Akuntansi", 300, date_from="2026-12-02", date_to="2026-12-04")
    assert p["needs_confirmation"] and store.list("tasks") == []
    for s in p["sessions"]:
        assert s["minutes"] <= 90
        assert not (s["date"] == "2026-12-02" and "16:00" <= s["time"] < "19:15")  # tidak menabrak bimbel
    per_day = {}
    for s in p["sessions"]:
        per_day[s["date"]] = per_day.get(s["date"], 0) + s["minutes"]
    assert max(per_day.values()) <= 180
    ok = tb.create_study_plan("Akuntansi", 300, date_from="2026-12-02", date_to="2026-12-04", confirmed=True)
    assert ok["ok"] and len(store.list("tasks")) == len(ok["created_task_ids"]) > 0

def test_journal_create_and_append(tb, store):
    r = tb.create_journal_entry(date="2026-11-28", text="Hari ini seru")
    assert r["ok"] and not tb.create_journal_entry(date="2026-11-28")["ok"]
    tb.update_journal_entry(date="2026-11-28", append_text="Tambahan")
    page = store.list("journal_pages", entry_id=r["entry"]["id"])[0]
    assert [o["text"] for o in page["canvas"]["objects"]] == ["Hari ini seru", "Tambahan"]

def test_goal_complete(tb):
    g = tb.create_goal("Baca bab 3", date="2026-12-01")["goal"]
    r = tb.complete_goal(title_query="bab 3")
    assert r["goal"]["done"] and r["goal"]["progress"] == 100

def test_unknown_tool_safe(tb):
    assert tb.call("drop_database", {})["ok"] is False

def test_chat_executes_real_db_write(store):
    llm = ScriptedLLM([fc("add_expense", amount=15000, category="Food", description="makan siang", date="2026-11-28"),
                       say("Done! Pengeluaran Rp15.000 sudah masuk ke kategori makanan.")])
    out = run_chat(store, llm, "tadi makan siang 15 ribu")
    assert out["actions"][0]["result"]["ok"] and "15.000" in out["reply"]
    assert [x["amount"] for x in store.list("expense_transactions")] == [15000]
    assert len(store.list("messages")) == 2

def test_chat_failure_surfaces_ok_false(store):
    llm = ScriptedLLM([fc("add_expense", amount=-1), say("Maaf, nominalnya tidak valid.")])
    out = run_chat(store, llm, "keluar -1")
    assert out["actions"][0]["result"]["ok"] is False and store.list("expense_transactions") == []

def test_chat_keeps_context_and_system_has_today(store):
    llm = ScriptedLLM([say("Halo!"), say("Masih ingat.")])
    a = run_chat(store, llm, "hai")
    run_chat(store, llm, "ingat aku?", a["conversation_id"])
    assert len(llm.calls[1]["contents"]) == 3 and "Asia/Jakarta" in llm.calls[1]["system"] and llm.calls[0]["n_tools"] == 18  # 17 fungsi dari brief + list_tasks

def test_thought_signature_is_passed_back_verbatim(store):
    first = {"candidates": [{"content": {"parts": [{"functionCall": {"name": "add_expense", "args": {"amount": 5000, "category": "Food", "date": "2026-11-28"}}, "thoughtSignature": "SIG-123"}]}}]}
    llm = ScriptedLLM([first, say("Done!")])
    run_chat(store, llm, "jajan 5 ribu")
    model_turn = llm.calls[1]["contents"][-2]
    assert model_turn["role"] == "model" and model_turn["parts"][0]["thoughtSignature"] == "SIG-123"
    assert llm.calls[1]["contents"][-1]["parts"][0]["functionResponse"]["name"] == "add_expense"
