"""Logika jadwal: zona waktu WIB, perluasan kegiatan berulang, deteksi bentrok, peta kalender."""
from __future__ import annotations

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from .db import Store

TZ = ZoneInfo("Asia/Jakarta")
DAYS_ID = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]


def now() -> datetime:
    return datetime.now(TZ)


def today_str() -> str:
    return now().date().isoformat()


def d(s: str) -> date:
    return date.fromisoformat(s)


def add_days(s: str, n: int) -> str:
    return (d(s) + timedelta(days=n)).isoformat()


def to_min(t: str | None) -> int | None:
    if not t:
        return None
    h, m = t.split(":")
    return int(h) * 60 + int(m)


def from_min(m: int) -> str:
    m = max(0, min(m, 24 * 60 - 1))
    return f"{m // 60:02d}:{m % 60:02d}"


def _dates_for(ev: dict, start: str, end: str) -> list[str]:
    """Semua tanggal kemunculan sebuah kegiatan dalam rentang [start, end]."""
    first = d(ev["date"])
    rng_start, rng_end = d(start), d(end)
    rec = ev.get("recurrence")
    span = 0
    if ev.get("end_date"):
        span = max(0, (d(ev["end_date"]) - first).days)
    out: list[str] = []
    if not rec:
        for i in range(span + 1):
            day = first + timedelta(days=i)
            if rng_start <= day <= rng_end:
                out.append(day.isoformat())
        return out
    until = d(rec["until"]) if rec.get("until") else rng_end
    last = min(until, rng_end)
    interval = max(1, rec.get("interval", 1))
    day = max(first, rng_start)
    while day <= last:
        ok = False
        if rec["freq"] == "daily":
            ok = (day - first).days % interval == 0
        elif rec["freq"] == "weekly":
            weeks = ((day - first).days + first.weekday()) // 7
            days = rec.get("days") or [first.weekday()]
            ok = day.weekday() in days and weeks % interval == 0 and day >= first
        elif rec["freq"] == "monthly":
            months = (day.year - first.year) * 12 + day.month - first.month
            ok = day.day == first.day and months % interval == 0 and months >= 0
        if ok:
            out.append(day.isoformat())
        day += timedelta(days=1)
    return out


def expand_events(events: list[dict], start: str, end: str, category: str | None = None) -> list[dict]:
    """Ubah kegiatan (termasuk yang berulang) menjadi daftar kemunculan per tanggal."""
    occ = []
    for ev in events:
        if category and ev.get("category") != category:
            continue
        for day in _dates_for(ev, start, end):
            if day in (ev.get("exceptions") or []):
                continue
            occ.append({**ev, "event_id": ev["id"], "occ_date": day, "recurring": bool(ev.get("recurrence"))})
    occ.sort(key=lambda o: (o["occ_date"], o.get("start") or "00:00"))
    return occ


def find_conflicts(store: Store, day: str, start: str | None, minutes: int, end: str | None = None,
                   exclude_id: str | None = None) -> list[dict]:
    """Cari kegiatan/tugas ber-jam lain yang bertabrakan dengan rentang [start, start+minutes)."""
    s = to_min(start)
    if s is None:
        return []
    e = to_min(end) if end else s + minutes
    if e <= s:
        e = s + minutes
    found = []
    for o in expand_events(store.list("events"), day, day):
        os_, oe = to_min(o.get("start")), to_min(o.get("end"))
        if os_ is None or o["event_id"] == exclude_id:
            continue
        oe = oe if oe and oe > os_ else os_ + 60
        if s < oe and os_ < e:
            found.append({"type": "event", "id": o["event_id"], "title": o["title"], "start": o["start"], "end": from_min(oe)})
    for t in store.list("tasks"):
        if t.get("date") != day or t.get("done") or t["id"] == exclude_id or not t.get("time"):
            continue
        ts = to_min(t["time"])
        te = ts + int(t.get("minutes") or 60)
        if s < te and ts < e:
            found.append({"type": "task", "id": t["id"], "title": t["title"], "start": t["time"], "end": from_min(te)})
    return found


def calendar_map(store: Store, start: str, end: str) -> dict:
    """Peta tanggal -> isi hari itu. Dipakai kalender untuk menyorot tanggal secara otomatis (tidak ada data tetap)."""
    days: dict[str, dict] = {}

    def slot(day: str) -> dict:
        return days.setdefault(day, {"events": [], "tasks": [], "goals": [], "deadlines": [], "exams": [], "journal": False})

    for o in expand_events(store.list("events"), start, end):
        slot(o["occ_date"])["events"].append(o)
    for ex in store.list("examinations"):
        if start <= ex["date"] <= end:
            slot(ex["date"])["exams"].append(ex["subject"])
    for t in store.list("tasks"):
        if t.get("date") and start <= t["date"] <= end:
            slot(t["date"])["tasks"].append(t)
        if t.get("deadline") and start <= t["deadline"] <= end:
            slot(t["deadline"])["deadlines"].append({"id": t["id"], "title": t["title"], "done": t.get("done", False)})
    for g in store.list("goals"):
        if start <= g["date"] <= end:
            slot(g["date"])["goals"].append(g)
    for j in store.list("journal_entries"):
        if start <= j["date"] <= end:
            slot(j["date"])["journal"] = True
    return days
