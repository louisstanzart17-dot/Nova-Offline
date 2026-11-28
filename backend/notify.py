"""Rencana notifikasi. Server menghitung daftar pengingat; aplikasi Android menjadwalkannya secara lokal (offline)
lewat Capacitor Local Notifications. ID deterministik, jadi sinkronisasi ulang tidak membuat notifikasi dobel."""
from __future__ import annotations

import zlib
from datetime import datetime, timedelta

from .db import Store
from .schedule import TZ, add_days, d, expand_events, now, to_min, today_str

DEFAULTS = {
    "enabled": True, "school": True, "tutoring": True, "exam": True, "deadline": True, "goals": True, "study": True,
    "custom": True, "school_lead": 30, "tutoring_lead": 45, "exam_lead": 60, "deadline_lead": 720,
    "goals_time": "07:00", "vibrate": True, "sound": True,
}
CHANNELS = {  # id channel -> (nama, pentingnya 1-5)
    "nova-school": ("Sekolah", 4), "nova-tutoring": ("Bimbel", 4), "nova-exam": ("Ujian", 5),
    "nova-deadline": ("Tenggat", 4), "nova-goals": ("Target harian", 3), "nova-study": ("Belajar", 3), "nova-custom": ("Pengingat", 4),
}


def nid(*parts: str) -> int:
    return zlib.crc32("|".join(parts).encode()) & 0x7FFFFFFF


def get_settings(store: Store) -> dict:
    return {**DEFAULTS, **(store.get("notification_settings", "me") or {})}


def _at(day: str, minutes: int) -> datetime:
    return datetime.fromisoformat(day).replace(tzinfo=TZ) + timedelta(minutes=minutes)


def build_plan(store: Store, days: int = 14, current: datetime | None = None) -> dict:
    cfg = get_settings(store)
    current = current or now()
    start = current.date().isoformat()
    end = add_days(start, days)
    out: dict[int, dict] = {}

    def push(kind: str, channel: str, source: str, day: str, when: datetime, title: str, body: str):
        if when <= current:
            return
        i = nid(kind, source, day, when.strftime("%H:%M"))
        out[i] = {"id": i, "kind": kind, "channel": channel, "title": title, "body": body, "at": when.isoformat(), "date": day}

    if not cfg["enabled"]:
        return {"settings": cfg, "channels": CHANNELS, "notifications": [], "count": 0}

    for o in expand_events(store.list("events"), start, end):
        cat = o["category"]
        if not cfg.get(cat if cat in ("school", "tutoring", "exam", "deadline") else "custom", True):
            continue
        ch = {"school": "nova-school", "tutoring": "nova-tutoring", "exam": "nova-exam", "deadline": "nova-deadline"}.get(cat, "nova-custom")
        lead = {"school": cfg["school_lead"], "tutoring": cfg["tutoring_lead"], "exam": cfg["exam_lead"], "deadline": cfg["deadline_lead"]}.get(cat, 15)
        if o.get("start"):
            when = _at(o["occ_date"], to_min(o["start"]) - lead)
            body = f"Mulai {o['start']}" + (f" di {o['location']}" if o.get("location") else "") + f" ({lead} menit lagi)"
        else:  # kegiatan seharian: ingatkan pukul 07:00 (untuk rentang multi-hari, hanya di hari pertama)
            if o.get("end_date") and o["occ_date"] != o["date"]:
                continue
            when = _at(o["occ_date"], 7 * 60)
            body = "Hari ini."
        push(cat, ch, o["event_id"], o["occ_date"], when, o["title"], body)

    for ex in store.list("examinations"):
        if not cfg["exam"] or not (start <= ex["date"] <= end):
            continue
        if ex.get("start"):
            when = _at(ex["date"], to_min(ex["start"]) - cfg["exam_lead"])
            body = f"Ujian jam {ex['start']}" + (f", ruang {ex['room']}" if ex.get("room") else "") + ("" if ex.get("verified") else " (jadwal belum terverifikasi)")
        else:
            when, body = _at(ex["date"], 7 * 60), "Ujian hari ini."
        push("exam", "nova-exam", ex["id"], ex["date"], when, f"Ujian {ex['subject']}", body)
        push("exam", "nova-exam", ex["id"] + "-eve", add_days(ex["date"], -1), _at(add_days(ex["date"], -1), 19 * 60), f"Besok ujian {ex['subject']}", "Siapkan alat tulis dan istirahat cukup.")

    for t in store.list("tasks"):
        if t.get("done"):
            continue
        if t.get("deadline") and cfg["deadline"] and start <= t["deadline"] <= end:
            push("deadline", "nova-deadline", t["id"], t["deadline"], _at(t["deadline"], 8 * 60), f"Tenggat: {t['title']}", "Tenggatnya hari ini." )
            push("deadline", "nova-deadline", t["id"] + "-eve", add_days(t["deadline"], -1), _at(add_days(t["deadline"], -1), 19 * 60), f"Besok tenggat: {t['title']}", "Masih sempat dicicil malam ini.")
        if t.get("date") and t.get("time") and start <= t["date"] <= end:
            study = t.get("kind") == "study"
            if cfg["study" if study else "custom"]:
                push("study" if study else "custom", "nova-study" if study else "nova-custom", t["id"], t["date"],
                     _at(t["date"], to_min(t["time"]) - 10), t["title"], f"Mulai {t['time']} (10 menit lagi)")

    if cfg["goals"]:
        gh, gm = cfg["goals_time"].split(":")
        for i in range(days + 1):
            day = add_days(start, i)
            goals = [g for g in store.list("goals") if g["date"] == day and not g["done"]]
            if goals:
                push("goals", "nova-goals", "daily", day, _at(day, int(gh) * 60 + int(gm)), f"{len(goals)} target hari ini", ", ".join(g["title"] for g in goals[:3]))

    items = sorted(out.values(), key=lambda x: x["at"])[:60]  # batas aman jumlah alarm terjadwal di Android
    return {"settings": cfg, "channels": CHANNELS, "notifications": items, "count": len(items),
            "note": "Notifikasi dijadwalkan lokal di perangkat. Mode Jangan Ganggu milik Android tetap dihormati."}
