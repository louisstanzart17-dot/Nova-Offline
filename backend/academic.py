"""Mode akademik XII-4 SB. Hanya memakai fakta yang disebut pengguna; sisanya harus diisi/diverifikasi sendiri."""
from __future__ import annotations

from .db import Store
from .schedule import d, expand_events, today_str

EXAM_START = "2026-11-30"
EXAM_END = "2026-12-12"
TUTORING = [  # hari 0=Senin
    {"days": [0, 2], "start": "17:15", "end": "18:45"},   # Senin & Rabu
    {"days": [4], "start": "16:00", "end": "19:15"},      # Jumat
]
SEED_FLAG = "academic_seeded"


def seed_academic(store: Store) -> dict:
    """Isi satu kali: bimbel rutin dan periode ujian. TIDAK mengisi jadwal pelajaran atau jadwal ujian per mapel."""
    me = store.get("users", "me") or store.set("users", "me", {"name": "Vanessa", "school": "SMA Dr. Wahidin Sudirohusodo Medan", "group": "XII-4 SB"})
    if me.get(SEED_FLAG):
        return {"seeded": False}
    for t in TUTORING:
        store.add("events", {
            "title": "Bimbel", "date": "2026-11-30" if 0 in t["days"] else "2026-11-27", "end_date": None,
            "start": t["start"], "end": t["end"], "category": "tutoring", "location": "", "notes": "Jadwal bimbel rutin dari pengguna.",
            "recurrence": {"freq": "weekly", "interval": 1, "days": t["days"], "until": None}, "exceptions": [],
        })
    store.add("events", {
        "title": "Periode Ujian", "date": EXAM_START, "end_date": EXAM_END, "start": None, "end": None,
        "category": "exam", "location": "", "notes": "Periode ujian 30 Nov - 12 Des 2026. Jadwal per mata pelajaran belum diisi: lengkapi di tab Akademik.",
        "recurrence": None, "exceptions": [],
    })
    store.update("users", "me", {SEED_FLAG: True})
    return {"seeded": True}


def overview(store: Store, today: str | None = None) -> dict:
    today = today or today_str()
    exams = sorted(store.list("examinations"), key=lambda e: (e["date"], e.get("start") or ""))
    subjects = store.list("subjects")
    days_to_start = (d(EXAM_START) - d(today)).days
    days_to_end = (d(EXAM_END) - d(today)).days
    if days_to_start > 0:
        phase, label = "before", f"Ujian dimulai {days_to_start} hari lagi"
    elif days_to_end >= 0:
        phase, label = "during", "Periode ujian sedang berlangsung"
    else:
        phase, label = "after", "Periode ujian sudah selesai"
    upcoming = [e for e in exams if e["date"] >= today]
    next_exam = upcoming[0] if upcoming else None
    tasks = [t for t in store.list("tasks") if t.get("kind") in ("assignment", "study")]
    sessions = store.list("study_sessions")
    by_subject: dict[str, int] = {}
    for s in sessions:
        by_subject[s["subject"] or "Umum"] = by_subject.get(s["subject"] or "Umum", 0) + s["minutes"]
    week_start = today
    return {
        "group": "XII-4 SB", "school": "SMA Dr. Wahidin Sudirohusodo Medan",
        "exam_period": {"start": EXAM_START, "end": EXAM_END, "days_to_start": days_to_start, "phase": phase, "label": label},
        "exams": exams, "next_exam": next_exam,
        "roster_status": "kosong" if not exams else ("belum diverifikasi" if any(not e.get("verified") for e in exams) else "terverifikasi"),
        "subjects": subjects,
        "assignments": [t for t in tasks if t["kind"] == "assignment"],
        "revision": [t for t in tasks if t["kind"] == "study" and not t.get("done")],
        "tutoring": expand_events(store.list("events"), today, _plus(today, 14), "tutoring"),
        "study_minutes_total": sum(s["minutes"] for s in sessions),
        "study_minutes_by_subject": by_subject,
        "week_start": week_start,
    }


def _plus(day: str, n: int) -> str:
    from .schedule import add_days
    return add_days(day, n)
