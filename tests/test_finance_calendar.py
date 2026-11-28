from backend import finance, academic
from backend.schedule import calendar_map, expand_events

def test_finance_math(tb, store):
    tb.add_income(500000, "Allowance", "2026-11-02"); tb.add_income(100000, "Gift", "2026-11-10")
    tb.add_expense(25000, "Food", "2026-11-03"); tb.add_expense(75000, "Shopping", "2026-11-04")
    s = finance.summary(store, "2026-11")
    assert (s["income"], s["expense"], s["month_balance"], s["available_balance"]) == (600000, 100000, 500000, 500000)
    assert s["by_category"] == {"Food": 25000, "Shopping": 75000}
    store.add("savings_goals", {"name": "Laptop", "target": 5000000, "current": 200000, "target_date": None})
    assert finance.summary(store, "2026-11")["available_balance"] == 300000

def test_budget_remaining(tb, store):
    tb.create_budget("2026-11", 400000, 100000, 80000)
    tb.add_expense(30000, "Food", "2026-11-03"); tb.add_expense(50000, "Entertainment", "2026-11-05")
    s = finance.summary(store, "2026-11")
    assert s["remaining_budget"] == 320000 and s["flexible_remaining"] == 30000
    assert tb.create_budget("2026-11", 500000)["updated_existing"]
    assert len(store.list("budgets")) == 1

def test_empty_finance_has_no_invented_numbers(tb, store):
    s = finance.summary(store, "2026-11")
    assert s["income"] == s["expense"] == s["available_balance"] == 0 and s["budget"] is None
    r = tb.evaluate_reward(name="Sepatu", price=300000)
    assert r["verdict"] == "unknown"

def test_reward_verdicts(tb, store):
    tb.add_income(1000000, "Allowance", "2026-11-01")
    import datetime
    cur = datetime.date.today().isoformat()[:7]
    tb.add_income(1000000, "Allowance", cur + "-01")
    assert tb.evaluate_reward(name="Mouse", price=50000)["verdict"] == "within_budget"
    assert tb.evaluate_reward(name="Laptop", price=9000000)["verdict"] == "save_more"
    r = tb.evaluate_reward(name="Tas", price=1500000)
    assert r["verdict"] == "wait" and "keputusan" in r["note"].lower()

def test_weekly_recurrence(tb, store):
    tb.create_event("Bimbel", "2026-11-30", start="17:15", end="18:45", category="tutoring", recurrence_freq="weekly", recurrence_days=[0, 2])
    occ = expand_events(store.list("events"), "2026-11-30", "2026-12-13")
    assert [o["occ_date"] for o in occ] == ["2026-11-30", "2026-12-02", "2026-12-07", "2026-12-09"]

def test_calendar_highlighting_is_data_driven(tb, store):
    assert calendar_map(store, "2026-12-01", "2026-12-31") == {}
    tb.create_event("Les", "2026-12-05", category="school"); tb.create_task("PR", date="2026-12-06", deadline="2026-12-08")
    tb.create_goal("Target", date="2026-12-06"); tb.create_journal_entry(date="2026-12-07")
    m = calendar_map(store, "2026-12-01", "2026-12-31")
    assert set(m) == {"2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08"}
    assert m["2026-12-07"]["journal"] and m["2026-12-08"]["deadlines"][0]["title"] == "PR"

def test_academic_seed_only_stated_facts(store):
    assert academic.seed_academic(store)["seeded"] and not academic.seed_academic(store)["seeded"]
    occ = expand_events(store.list("events"), "2026-11-30", "2026-12-06")
    tut = [(o["occ_date"], o["start"], o["end"]) for o in occ if o["category"] == "tutoring"]
    assert tut == [("2026-11-30", "17:15", "18:45"), ("2026-12-02", "17:15", "18:45"), ("2026-12-04", "16:00", "19:15")]
    assert store.list("examinations") == [] and store.list("subjects") == []  # tidak mengarang jadwal mapel
    ov = academic.overview(store, "2026-11-28")
    assert ov["exam_period"]["days_to_start"] == 2 and ov["roster_status"] == "kosong"
