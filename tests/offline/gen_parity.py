"""Membuat data uji + hasil 'jawaban benar' dari backend Python, untuk dibandingkan dengan mesin offline JS.
Jalankan dari akar proyek:  python tests/offline/gen_parity.py  ->  tests/offline/parity.json"""
import json
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

import backend.academic as academic
import backend.finance as finance
import backend.notify as notify
import backend.schedule as schedule
import backend.tools as tools
from backend.db import COLLECTIONS, SQLiteStore

NOW = datetime(2026, 11, 28, 11, 0, tzinfo=schedule.TZ)
TODAY = NOW.date().isoformat()
for mod in (schedule, finance, tools, academic, notify):
    if hasattr(mod, "today_str"):
        mod.today_str = lambda: TODAY
    if hasattr(mod, "now"):
        mod.now = lambda: NOW

store = SQLiteStore(":memory:")
n = {"i": 0}


def add(col, data):
    n["i"] += 1
    return store.add(col, data, doc_id=f"{col[:3]}{n['i']:03d}")


EV = dict(end_date=None, start=None, end=None, location="", notes="", recurrence=None, exceptions=[])
academic.seed_academic(store)
add("events", {**EV, "title": "Kelas harian", "date": "2026-11-25", "start": "07:00", "end": "07:45", "category": "school", "recurrence": {"freq": "daily", "interval": 2, "days": [], "until": "2026-12-10"}})
add("events", {**EV, "title": "Rapat bulanan", "date": "2026-10-30", "start": "19:00", "end": "20:00", "category": "personal", "location": "Zoom", "recurrence": {"freq": "monthly", "interval": 1, "days": [], "until": None}})
add("events", {**EV, "title": "Olahraga", "date": "2026-11-02", "start": "06:00", "end": "07:00", "category": "personal", "recurrence": {"freq": "weekly", "interval": 2, "days": [0, 3], "until": None}, "exceptions": ["2026-11-16"]})
add("events", {**EV, "title": "Lomba akuntansi", "date": "2026-12-05", "category": "deadline"})
add("events", {**EV, "title": "Nonton bareng", "date": "2026-11-29", "start": "18:00", "end": "19:30", "category": "personal", "location": "Bioskop"})
add("events", {**EV, "title": "Kemah", "date": "2026-12-18", "end_date": "2026-12-20", "category": "personal"})
for t in [
    dict(title="PR Matematika bab 3", date="2026-11-28", time="16:00", minutes=90, deadline="2026-11-30", priority="high", kind="assignment", subject="Matematika"),
    dict(title="Belajar Akuntansi", date="2026-11-28", time="19:30", minutes=60, kind="study", subject="Akuntansi"),
    dict(title="Belajar Fisika", date="2026-11-29", time="16:00", minutes=60, kind="study", subject="Fisika"),
    dict(title="Beli buku", date="2026-11-29", deadline="2026-12-01"),
    dict(title="Tugas Bahasa Inggris", deadline="2026-12-03", kind="assignment", subject="Bahasa Inggris"),
    dict(title="Selesai kemarin", date="2026-11-27", time="10:00", done=True),
]:
    add("tasks", {"minutes": 60, "priority": "normal", "kind": "task", "subject": "", "done": False, "notes": "", "date": None, "time": None, "deadline": None, **t})
for g in [("Baca 20 halaman", "2026-11-28", False), ("Olahraga ringan", "2026-11-28", True), ("Rapikan meja", "2026-11-29", False), ("Latihan soal", "2026-11-30", False)]:
    add("goals", {"title": g[0], "date": g[1], "priority": "normal", "deadline_time": None, "progress": 100 if g[2] else 0, "done": g[2], "notes": ""})
for amt, cat, dt in [(500000, "Allowance", "2026-09-01"), (500000, "Allowance", "2026-10-01"), (500000, "Allowance", "2026-11-01"), (250000, "Prize", "2026-11-10")]:
    add("income_transactions", {"amount": amt, "category": cat, "date": dt, "description": ""})
for amt, cat, dt in [(35000, "Food", "2026-09-05"), (120000, "Education", "2026-10-07"), (45000, "Food", "2026-11-03"), (60000, "Shopping", "2026-11-12"), (25000, "Transportation", "2026-11-28"), (80000, "Entertainment", "2026-11-15"), (15000, "Food", "2026-11-28")]:
    add("expense_transactions", {"amount": amt, "category": cat, "date": dt, "description": "uji"})
add("budgets", {"month": "2026-11", "spending_budget": 400000, "savings_allocation": 100000, "flexible_budget": 75000})
add("savings_goals", {"name": "Laptop", "target": 6000000, "current": 400000, "target_date": "2027-04-01"})
add("savings_goals", {"name": "Dana darurat", "target": 1000000, "current": 1000000, "target_date": None})
add("savings_goals", {"name": "Liburan", "target": 900000, "current": 150000, "target_date": "2027-01-14"})
add("wishlists", {"name": "Earbuds", "price": 150000, "category": "Shopping", "priority": "normal", "desired_date": None, "status": "wishlist", "last_evaluation": None})
add("wishlists", {"name": "Tas baru", "price": 900000, "category": "Shopping", "priority": "low", "desired_date": None, "status": "wishlist", "last_evaluation": None})
for ex in [("Matematika", "2026-11-30", "07:30", "09:30", "A1", False), ("Akuntansi", "2026-12-01", None, None, "", True), ("Fisika", "2026-12-03", "10:00", "12:00", "B2", False)]:
    add("examinations", {"subject": ex[0], "date": ex[1], "start": ex[2], "end": ex[3], "room": ex[4], "verified": ex[5], "notes": ""})
add("study_sessions", {"subject": "Akuntansi", "date": "2026-11-27", "minutes": 45})
add("study_sessions", {"subject": "", "date": "2026-11-28", "minutes": 30})
add("subjects", {"name": "Matematika", "group": "XII SB", "progress": 40, "color": "lav", "topics": ["Limit"]})
add("journal_entries", {"date": "2026-11-27", "title": "Kemarin", "mood": "senang", "page_count": 1})

docs = {c: store.list(c) for c in COLLECTIONS}
box = tools.ToolBox(store)
cases = []


def case(name, args, result):
    cases.append({"name": name, "args": args, "expected": json.loads(json.dumps(result, default=str))})


for rng in [("2026-11-23", "2026-12-14"), ("2026-12-01", "2026-12-31"), ("2026-11-28", "2026-11-28")]:
    case("expand_events", list(rng), schedule.expand_events(store.list("events"), *rng))
    case("calendar_map", list(rng), schedule.calendar_map(store, *rng))
    case("get_schedule", list(rng), box.get_schedule(*rng))
    case("get_calendar_events", list(rng), box.get_calendar_events(*rng))
for c in [("2026-11-30", "17:30", 60, None, None), ("2026-11-29", "18:30", 30, None, None), ("2026-11-28", "16:30", 30, None, None), ("2026-11-28", "20:00", 60, None, None), ("2026-12-02", "17:00", 120, "19:00", None)]:
    case("find_conflicts", list(c), schedule.find_conflicts(store, c[0], c[1], c[2], c[3], c[4]))
for m in [None, "2026-11", "2026-10", "2026-01"]:
    case("finance_summary", [m], finance.summary(store, m))
case("monthly_savings_need", [TODAY], finance.monthly_savings_need(store, TODAY))
case("suggest_reward_budget", [], finance.suggest_reward_budget(store))
for nm, pr, prio in [("Earbuds", 150000, "normal"), ("Tas baru", 900000, "low"), ("Laptop gaming", 20000000, "high"), ("Stiker", 5000, "normal"), ("Jam tangan", 330000, "normal")]:
    case("evaluate_purchase", [nm, pr, prio], finance.evaluate_purchase(store, nm, pr, prio))
case("notify_plan_14", [14], notify.build_plan(store, 14, NOW))
case("notify_plan_30", [30], notify.build_plan(store, 30, NOW))
for t in ["2026-11-28", "2026-11-30", "2026-12-05", "2026-12-20"]:
    case("academic_overview", [t], academic.overview(store, t))
for a in [dict(subject="Akuntansi", total_minutes=300, date_from="2026-12-02", date_to="2026-12-05"), dict(subject="Fisika", total_minutes=500, date_from="2026-11-30", date_to="2026-12-02", preferred_start="17:00"), dict(subject="X", total_minutes=60, date_from="2026-12-03", date_to="2026-12-03")]:
    case("create_study_plan", [a], box.create_study_plan(**a))
for d in ["2026-11-28", "2026-11-29"]:
    case("get_daily_recap", [d], box.get_daily_recap(d))
for i in range(1, 12):
    pass
case("nid", [["deadline", "tsk001", "2026-11-30", "08:00"], ["exam", "abc-eve", "2026-12-01", "19:00"], ["goals", "daily", "2026-11-28", "07:00"]],
     [notify.nid("deadline", "tsk001", "2026-11-30", "08:00"), notify.nid("exam", "abc-eve", "2026-12-01", "19:00"), notify.nid("goals", "daily", "2026-11-28", "07:00")])
for q in [("pr mate",), ("belajar",), ("tugas inggris",), ("beli",), ("fisik",), ("zzz",), ("pr matematika bab 3",)]:
    case("find_task", list(q), (lambda r: {"ok": r[1] is None, "id": (r[0] or {}).get("id"), "err": (r[1] or {}).get("error"), "cand": [c["id"] for c in (r[1] or {}).get("candidates", [])]})(box._find("tasks", None, q[0])))
(Path(__file__).parent / "parity.json").write_text(json.dumps({"now": NOW.isoformat(), "docs": docs, "cases": cases}, ensure_ascii=False, default=str))
print("OK", len(cases), "kasus ->", Path(__file__).parent / "parity.json")
