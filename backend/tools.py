"""Fungsi (tools) yang dipanggil Gemini. Semuanya benar-benar membaca/menulis database.

Aturan penting:
  * Hasil selalu berbentuk {"ok": True/False, ...}. Gemini hanya boleh bilang "sudah" kalau ok == True.
  * Penghapusan dan rencana belajar butuh konfirmasi (confirmed=true) sebelum benar-benar menulis.
  * Kalau jadwal bentrok, tidak ada yang ditulis sampai pengguna setuju (allow_conflict=true).
"""
from __future__ import annotations

import difflib
import uuid
from typing import Any, Callable

from pydantic import ValidationError

from . import finance
from .db import Store
from .schedule import (DAYS_ID, add_days, calendar_map, d, expand_events, find_conflicts, from_min, now, to_min,
                       today_str)
from .schemas import (EVENT_CATEGORIES, EXPENSE_CATEGORIES, INCOME_CATEGORIES, Budget, Event, Expense, Goal, Income,
                      JournalEntry, JournalPage, Task)


def _err(msg: str, **extra) -> dict:
    return {"ok": False, "error": msg, **extra}


def text_box(text: str, left: int = 60, top: int = 80, size: int = 34, color: str = "#49434C") -> dict:
    """Objek teks Fabric.js (IText) supaya isi jurnal dari AI bisa diedit di kanvas."""
    return {
        "type": "textbox", "version": "5.3.0", "left": left, "top": top, "width": 880, "text": text,
        "fontSize": size, "fontFamily": "Mali", "fill": color, "lineHeight": 1.3,
    }


class ToolBox:
    def __init__(self, store: Store):
        self.s = store

    # ---------- util ----------
    def _find(self, col: str, task_id: str | None, query: str | None, only_open: bool = False, key: str = "title"):
        if task_id:
            doc = self.s.get(col, task_id)
            return (doc, None) if doc else (None, _err("Data tidak ditemukan.", id=task_id))
        if not query:
            return None, _err("Sebutkan id atau kata kunci judulnya.")
        q = query.lower().strip()
        items = [x for x in self.s.list(col) if not (only_open and x.get("done"))]
        hits = [x for x in items if q in x.get(key, "").lower() or q in (x.get("subject", "") or "").lower()]
        if not hits:
            close = difflib.get_close_matches(q, [x.get(key, "").lower() for x in items], n=3, cutoff=0.5)
            hits = [x for x in items if x.get(key, "").lower() in close]
        if not hits:
            return None, _err(f"Tidak ada yang cocok dengan '{query}'.")
        if len(hits) > 1:
            return None, _err("Ada lebih dari satu yang cocok. Tanyakan mana yang dimaksud.", candidates=[
                {"id": h["id"], "title": h.get(key), "date": h.get("date")} for h in hits[:6]])
        return hits[0], None

    def _validate(self, model, data: dict):
        try:
            return model(**data).model_dump(), None
        except ValidationError as e:
            return None, _err("Data tidak valid: " + "; ".join(f"{'.'.join(map(str, x['loc']))}: {x['msg']}" for x in e.errors()))

    # ---------- tugas ----------
    def create_task(self, title: str, date: str | None = None, time: str | None = None, minutes: int = 60,
                    deadline: str | None = None, priority: str = "normal", subject: str = "", kind: str = "task",
                    notes: str = "", allow_conflict: bool = False):
        data, err = self._validate(Task, dict(title=title, date=date, time=time, minutes=minutes, deadline=deadline,
                                              priority=priority, subject=subject, kind=kind, notes=notes))
        if err:
            return err
        if data["date"] and data["time"] and not allow_conflict:
            conflicts = find_conflicts(self.s, data["date"], data["time"], data["minutes"])
            if conflicts:
                return _err("Jadwal bentrok. Tanyakan pada pengguna apakah tetap ingin dimasukkan.", conflicts=conflicts, saved=False)
        doc = self.s.add("tasks", data)
        return {"ok": True, "task": doc}

    def update_task(self, task_id: str | None = None, title_query: str | None = None, title: str | None = None,
                    date: str | None = None, time: str | None = None, minutes: int | None = None,
                    deadline: str | None = None, priority: str | None = None, done: bool | None = None,
                    subject: str | None = None, notes: str | None = None, allow_conflict: bool = False):
        doc, err = self._find("tasks", task_id, title_query, only_open=task_id is None)
        if err:
            return err
        patch = {k: v for k, v in dict(title=title, date=date, time=time, minutes=minutes, deadline=deadline,
                                       priority=priority, done=done, subject=subject, notes=notes).items() if v is not None}
        merged, err = self._validate(Task, {**doc, **patch})
        if err:
            return err
        if ("date" in patch or "time" in patch) and merged["date"] and merged["time"] and not allow_conflict:
            conflicts = find_conflicts(self.s, merged["date"], merged["time"], merged["minutes"], exclude_id=doc["id"])
            if conflicts:
                return _err("Jadwal bentrok. Tanyakan pada pengguna apakah tetap ingin memindahkannya.", conflicts=conflicts, saved=False)
        return {"ok": True, "task": self.s.update("tasks", doc["id"], merged)}

    def delete_task(self, task_id: str | None = None, title_query: str | None = None, confirmed: bool = False):
        doc, err = self._find("tasks", task_id, title_query)
        if err:
            return err
        if not confirmed:
            return {"ok": False, "needs_confirmation": True, "saved": False,
                    "message": f"Tugas '{doc['title']}' akan dihapus. Minta konfirmasi pengguna, lalu panggil lagi dengan confirmed=true.",
                    "task": {"id": doc["id"], "title": doc["title"], "date": doc.get("date")}}
        self.s.delete("tasks", doc["id"])
        return {"ok": True, "deleted": {"id": doc["id"], "title": doc["title"]}}

    def list_tasks(self, date: str | None = None, status: str = "open", query: str | None = None):
        items = self.s.list("tasks")
        if date:
            items = [t for t in items if t.get("date") == date]
        if status == "open":
            items = [t for t in items if not t.get("done")]
        elif status == "done":
            items = [t for t in items if t.get("done")]
        if query:
            q = query.lower()
            items = [t for t in items if q in t["title"].lower() or q in (t.get("subject") or "").lower()]
        return {"ok": True, "count": len(items), "tasks": items[:40]}

    # ---------- kegiatan & jadwal ----------
    def create_event(self, title: str, date: str, start: str | None = None, end: str | None = None,
                     category: str = "personal", location: str = "", notes: str = "", end_date: str | None = None,
                     recurrence_freq: str | None = None, recurrence_days: list[int] | None = None,
                     recurrence_until: str | None = None, allow_conflict: bool = False):
        rec = None
        if recurrence_freq:
            rec = {"freq": recurrence_freq, "days": recurrence_days or [], "until": recurrence_until}
        data, err = self._validate(Event, dict(title=title, date=date, end_date=end_date, start=start, end=end,
                                               category=category, location=location, notes=notes, recurrence=rec))
        if err:
            return err
        if start and not allow_conflict:
            minutes = (to_min(end) - to_min(start)) if end and to_min(end) > to_min(start) else 60
            conflicts = find_conflicts(self.s, date, start, minutes, end)
            if conflicts:
                return _err("Jadwal bentrok. Tanyakan pada pengguna apakah tetap ingin dimasukkan.", conflicts=conflicts, saved=False)
        return {"ok": True, "event": self.s.add("events", data)}

    def get_calendar_events(self, date_from: str, date_to: str | None = None, category: str | None = None):
        date_to = date_to or date_from
        occ = expand_events(self.s.list("events"), date_from, date_to, category)
        return {"ok": True, "count": len(occ), "events": [
            {"event_id": o["event_id"], "date": o["occ_date"], "title": o["title"], "start": o.get("start"), "end": o.get("end"),
             "category": o["category"], "location": o.get("location"), "recurring": o["recurring"]} for o in occ]}

    def get_schedule(self, date_from: str, date_to: str | None = None):
        date_to = date_to or date_from
        if (d(date_to) - d(date_from)).days > 31:
            return _err("Rentang terlalu panjang (maksimal 31 hari).")
        cmap = calendar_map(self.s, date_from, date_to)
        out = []
        for day in sorted(cmap):
            c = cmap[day]
            out.append({
                "date": day, "weekday": DAYS_ID[d(day).weekday()],
                "events": [{"title": e["title"], "start": e.get("start"), "end": e.get("end"), "category": e["category"]} for e in c["events"]],
                "tasks": [{"id": t["id"], "title": t["title"], "time": t.get("time"), "done": t["done"], "priority": t["priority"]} for t in c["tasks"]],
                "goals": [{"id": g["id"], "title": g["title"], "done": g["done"], "priority": g["priority"]} for g in c["goals"]],
                "deadlines": c["deadlines"], "exams": c["exams"], "journal_written": c["journal"],
            })
        return {"ok": True, "from": date_from, "to": date_to, "days": out, "empty": not out}

    # ---------- keuangan ----------
    def add_income(self, amount: int, category: str = "Other", date: str | None = None, description: str = ""):
        data, err = self._validate(Income, dict(amount=amount, category=category, date=date or today_str(), description=description))
        return err or {"ok": True, "income": self.s.add("income_transactions", data)}

    def add_expense(self, amount: int, category: str = "Other", date: str | None = None, description: str = ""):
        data, err = self._validate(Expense, dict(amount=amount, category=category, date=date or today_str(), description=description))
        return err or {"ok": True, "expense": self.s.add("expense_transactions", data)}

    def get_financial_summary(self, month: str | None = None):
        return {"ok": True, **finance.summary(self.s, month)}

    def create_budget(self, month: str, spending_budget: int, savings_allocation: int = 0, flexible_budget: int | None = None):
        flex = flexible_budget if flexible_budget is not None else max(0, spending_budget - savings_allocation) // 4
        data, err = self._validate(Budget, dict(month=month, spending_budget=spending_budget, savings_allocation=savings_allocation, flexible_budget=flex))
        if err:
            return err
        existing = next((b for b in self.s.list("budgets") if b["month"] == month), None)
        doc = self.s.update("budgets", existing["id"], data) if existing else self.s.add("budgets", data)
        return {"ok": True, "budget": doc, "updated_existing": bool(existing)}

    def evaluate_reward(self, wishlist_id: str | None = None, name: str | None = None, price: int | None = None, priority: str = "normal"):
        if wishlist_id:
            w = self.s.get("wishlists", wishlist_id)
            if not w:
                return _err("Item wishlist tidak ditemukan.")
            name, price, priority = w["name"], w["price"], w["priority"]
        if not name or not price:
            return _err("Butuh nama dan harga barang.")
        res = finance.evaluate_purchase(self.s, name, int(price), priority)
        if wishlist_id:
            self.s.update("wishlists", wishlist_id, {"last_evaluation": {**res, "date": today_str()}})
        res["suggested_reward_budget"] = finance.suggest_reward_budget(self.s)
        return {"ok": True, **res}

    # ---------- jurnal ----------
    def create_journal_entry(self, date: str | None = None, title: str = "", text: str = "", mood: str = ""):
        date = date or today_str()
        if any(j["date"] == date for j in self.s.list("journal_entries")):
            return _err("Jurnal tanggal itu sudah ada. Gunakan update_journal_entry untuk menambah isi.", date=date)
        data, err = self._validate(JournalEntry, dict(date=date, title=title, mood=mood))
        if err:
            return err
        entry = self.s.add("journal_entries", data)
        canvas = {"version": "5.3.0", "objects": [text_box(text)] if text else [], "background": ""}
        page = self.s.add("journal_pages", JournalPage(entry_id=entry["id"], index=0, canvas=canvas).model_dump())
        return {"ok": True, "entry": entry, "page_id": page["id"]}

    def update_journal_entry(self, entry_id: str | None = None, date: str | None = None, title: str | None = None,
                             mood: str | None = None, append_text: str | None = None):
        entry = self.s.get("journal_entries", entry_id) if entry_id else next(
            (j for j in self.s.list("journal_entries") if j["date"] == (date or today_str())), None)
        if not entry:
            return _err("Jurnal tidak ditemukan. Buat dulu dengan create_journal_entry.")
        patch = {k: v for k, v in dict(title=title, mood=mood).items() if v is not None}
        if patch:
            self.s.update("journal_entries", entry["id"], patch)
        if append_text:
            pages = sorted(self.s.list("journal_pages", entry_id=entry["id"]), key=lambda p: p["index"])
            page = pages[-1] if pages else self.s.add("journal_pages", JournalPage(entry_id=entry["id"]).model_dump())
            canvas = page.get("canvas") or {"version": "5.3.0", "objects": []}
            objs = canvas.setdefault("objects", [])
            # taruh teks baru di bawah teks terakhir (jenis 'textbox' dari NOVA / 'i-text' dari kanvas), bukan menumpuk
            def _bottom(o):
                h = o["height"] * (o.get("scaleY") or 1) if o.get("height") else (
                    (o.get("fontSize") or 34) * (o.get("lineHeight") or 1.3) * max(1, len(str(o.get("text", "")).split("\n"))) + 20)
                return (o.get("top") or 0) + h
            bottoms = [_bottom(o) for o in objs if o.get("type") in ("textbox", "i-text")]
            top = (max(bottoms) + 20) if bottoms else 80
            objs.append(text_box(append_text, top=min(round(top), 1250)))
            self.s.update("journal_pages", page["id"], {"canvas": canvas})
        return {"ok": True, "entry": self.s.get("journal_entries", entry["id"])}

    # ---------- target harian ----------
    def create_goal(self, title: str, date: str | None = None, priority: str = "normal", deadline_time: str | None = None, notes: str = ""):
        data, err = self._validate(Goal, dict(title=title, date=date or today_str(), priority=priority, deadline_time=deadline_time, notes=notes))
        return err or {"ok": True, "goal": self.s.add("goals", data)}

    def complete_goal(self, goal_id: str | None = None, title_query: str | None = None, done: bool = True):
        doc, err = self._find("goals", goal_id, title_query, only_open=done and goal_id is None)
        if err:
            return err
        return {"ok": True, "goal": self.s.update("goals", doc["id"], {"done": done, "progress": 100 if done else doc.get("progress", 0)})}

    # ---------- rencana belajar ----------
    def create_study_plan(self, subject: str, total_minutes: int, date_from: str | None = None, date_to: str | None = None,
                          preferred_start: str = "16:00", confirmed: bool = False, max_daily_minutes: int = 180):
        """Buat sesi belajar realistis (maks 90 menit per sesi, ada jeda, tidak menabrak jadwal, tidak melebihi batas harian)."""
        start_day = date_from or add_days(today_str(), 1)
        end_day = date_to or add_days(start_day, 6)
        if (d(end_day) - d(start_day)).days > 30:
            return _err("Rentang rencana maksimal 30 hari.")
        if not (15 <= total_minutes <= 3000):
            return _err("Total waktu belajar harus antara 15 menit dan 50 jam.")
        remaining = total_minutes
        plan: list[dict] = []
        day = start_day
        while remaining > 0 and day <= end_day:
            used = sum(int(t.get("minutes") or 60) for t in self.s.list("tasks") if t.get("date") == day and t.get("kind") == "study" and not t.get("done"))
            cursor = to_min(preferred_start) or 16 * 60
            while remaining > 0 and used < max_daily_minutes and cursor < 21 * 60:
                block = min(90, remaining, max_daily_minutes - used)
                if block < 15:
                    break
                conflicts = find_conflicts(self.s, day, from_min(cursor), block)
                if conflicts:
                    cursor = max(to_min(c["end"]) for c in conflicts) + 10
                    continue
                if cursor + block > 21 * 60 + 30:
                    break
                plan.append({"date": day, "time": from_min(cursor), "minutes": block, "title": f"Belajar {subject}", "subject": subject})
                remaining -= block
                used += block
                cursor += block + 15
            day = add_days(day, 1)
        info = {"total_planned": total_minutes - remaining, "unplaced_minutes": remaining, "sessions": plan}
        if not plan:
            return _err("Tidak ada slot kosong dalam rentang itu. Coba perluas tanggalnya.")
        if not confirmed:
            return {"ok": False, "needs_confirmation": True, "saved": False,
                    "message": "Ini baru usulan, belum disimpan. Tampilkan ke pengguna, lalu panggil lagi dengan confirmed=true bila setuju.", **info}
        created = []
        for p in plan:
            data, err = self._validate(Task, {**p, "kind": "study"})
            if err:
                return err
            created.append(self.s.add("tasks", data)["id"])
        return {"ok": True, "created_task_ids": created, **info}

    # ---------- ringkasan harian ----------
    def get_daily_recap(self, date: str | None = None):
        day = date or today_str()
        tasks = [t for t in self.s.list("tasks") if t.get("date") == day]
        goals = [g for g in self.s.list("goals") if g["date"] == day]
        exp = [x for x in self.s.list("expense_transactions") if x["date"] == day]
        inc = [x for x in self.s.list("income_transactions") if x["date"] == day]
        journal = next((j for j in self.s.list("journal_entries") if j["date"] == day), None)
        nxt = self.get_schedule(add_days(day, 1), add_days(day, 3))["days"]
        study = sum(x["minutes"] for x in self.s.list("study_sessions") if x["date"] == day)
        return {
            "ok": True, "date": day,
            "tasks_done": [t["title"] for t in tasks if t["done"]], "tasks_open": [t["title"] for t in tasks if not t["done"]],
            "goals_done": [g["title"] for g in goals if g["done"]], "goals_open": [g["title"] for g in goals if not g["done"]],
            "expense_total": sum(x["amount"] for x in exp), "income_total": sum(x["amount"] for x in inc),
            "expense_items": [{"amount": x["amount"], "category": x["category"], "description": x["description"]} for x in exp],
            "journal_written": bool(journal), "study_minutes": study, "next_3_days": nxt,
        }

    # ---------- dispatcher ----------
    def call(self, name: str, args: dict[str, Any]) -> dict:
        fn: Callable | None = getattr(self, name, None) if name in TOOL_NAMES else None
        if fn is None:
            return _err(f"Fungsi tidak dikenal: {name}")
        try:
            clean = {k: v for k, v in (args or {}).items() if v is not None}
            return fn(**clean)
        except TypeError as e:
            return _err(f"Parameter tidak sesuai: {e}")
        except Exception as e:  # jangan sampai satu error menjatuhkan seluruh percakapan
            return _err(f"Gagal menjalankan {name}: {e}")


_S = "string"
_I = "integer"
_B = "boolean"
DATE = {"type": _S, "description": "Tanggal format YYYY-MM-DD (zona WIB)"}
TIME = {"type": _S, "description": "Jam 24 jam format HH:MM"}
PRIO = {"type": _S, "enum": ["high", "normal", "low"]}


def _fn(name, desc, props, req=None):
    params = {"type": "object", "properties": props}
    if req:
        params["required"] = req
    return {"name": name, "description": desc, "parameters": params}


TOOL_DECLARATIONS = [
    _fn("create_task", "Buat tugas/to-do (opsional berjam). Dicek bentrok dulu. Untuk PR/tugas sekolah pakai kind=assignment.",
        {"title": {"type": _S}, "date": DATE, "time": TIME, "minutes": {"type": _I, "description": "Durasi menit, default 60"},
         "deadline": DATE, "priority": PRIO, "subject": {"type": _S}, "kind": {"type": _S, "enum": ["task", "study", "assignment"]},
         "notes": {"type": _S}, "allow_conflict": {"type": _B, "description": "true hanya jika pengguna sudah setuju bentrok"}}, ["title"]),
    _fn("update_task", "Ubah/pindahkan/selesaikan tugas. Pakai task_id atau title_query (kata kunci judul/mapel).",
        {"task_id": {"type": _S}, "title_query": {"type": _S}, "title": {"type": _S}, "date": DATE, "time": TIME, "minutes": {"type": _I},
         "deadline": DATE, "priority": PRIO, "done": {"type": _B}, "subject": {"type": _S}, "notes": {"type": _S}, "allow_conflict": {"type": _B}}),
    _fn("delete_task", "Hapus tugas. WAJIB konfirmasi: panggil tanpa confirmed, tanya pengguna, lalu panggil lagi dengan confirmed=true.",
        {"task_id": {"type": _S}, "title_query": {"type": _S}, "confirmed": {"type": _B}}),
    _fn("list_tasks", "Daftar tugas, bisa difilter tanggal/status (open|done|all)/kata kunci.",
        {"date": DATE, "status": {"type": _S, "enum": ["open", "done", "all"]}, "query": {"type": _S}}),
    _fn("create_event", "Buat kegiatan kalender (sekolah, bimbel, ujian, pribadi, deadline), bisa berulang. recurrence_days: 0=Senin..6=Minggu.",
        {"title": {"type": _S}, "date": DATE, "end_date": DATE, "start": TIME, "end": TIME,
         "category": {"type": _S, "enum": EVENT_CATEGORIES}, "location": {"type": _S}, "notes": {"type": _S},
         "recurrence_freq": {"type": _S, "enum": ["daily", "weekly", "monthly"]},
         "recurrence_days": {"type": "array", "items": {"type": _I}}, "recurrence_until": DATE, "allow_conflict": {"type": _B}},
        ["title", "date"]),
    _fn("get_schedule", "Ambil jadwal lengkap (kegiatan, tugas, target, deadline, ujian) untuk satu tanggal atau rentang (maks 31 hari).",
        {"date_from": DATE, "date_to": DATE}, ["date_from"]),
    _fn("get_calendar_events", "Ambil kegiatan kalender saja (termasuk yang berulang) dalam rentang tanggal.",
        {"date_from": DATE, "date_to": DATE, "category": {"type": _S, "enum": EVENT_CATEGORIES}}, ["date_from"]),
    _fn("add_income", "Catat pemasukan dalam Rupiah (bilangan bulat). 25 ribu = 25000.",
        {"amount": {"type": _I}, "category": {"type": _S, "enum": INCOME_CATEGORIES}, "date": DATE, "description": {"type": _S}}, ["amount"]),
    _fn("add_expense", "Catat pengeluaran dalam Rupiah (bilangan bulat). Makan/jajan = Food, ojek/bensin = Transportation, buku/les = Education.",
        {"amount": {"type": _I}, "category": {"type": _S, "enum": EXPENSE_CATEGORIES}, "date": DATE, "description": {"type": _S}}, ["amount"]),
    _fn("get_financial_summary", "Ringkasan keuangan sebulan dari transaksi tersimpan: pemasukan, pengeluaran, saldo, sisa budget, tabungan, per kategori.",
        {"month": {"type": _S, "description": "YYYY-MM, default bulan ini"}}),
    _fn("create_budget", "Buat atau perbarui budget bulanan.",
        {"month": {"type": _S}, "spending_budget": {"type": _I}, "savings_allocation": {"type": _I}, "flexible_budget": {"type": _I}},
        ["month", "spending_budget"]),
    _fn("create_journal_entry", "Buat jurnal harian baru (satu per tanggal) dengan teks awal yang bisa diedit di kanvas scrapbook.",
        {"date": DATE, "title": {"type": _S}, "text": {"type": _S}, "mood": {"type": _S}}),
    _fn("update_journal_entry", "Ubah judul/mood jurnal atau tambahkan teks ke halaman terakhir jurnal.",
        {"entry_id": {"type": _S}, "date": DATE, "title": {"type": _S}, "mood": {"type": _S}, "append_text": {"type": _S}}),
    _fn("create_goal", "Buat target harian (hari ini atau besok).",
        {"title": {"type": _S}, "date": DATE, "priority": PRIO, "deadline_time": TIME, "notes": {"type": _S}}, ["title"]),
    _fn("complete_goal", "Tandai target harian selesai (atau batalkan dengan done=false).",
        {"goal_id": {"type": _S}, "title_query": {"type": _S}, "done": {"type": _B}}),
    _fn("create_study_plan", "Susun rencana belajar realistis. WAJIB konfirmasi: panggil dulu tanpa confirmed untuk melihat usulan, tampilkan ke pengguna, lalu confirmed=true setelah setuju.",
        {"subject": {"type": _S}, "total_minutes": {"type": _I}, "date_from": DATE, "date_to": DATE,
         "preferred_start": TIME, "confirmed": {"type": _B}, "max_daily_minutes": {"type": _I}}, ["subject", "total_minutes"]),
    _fn("evaluate_reward", "Nilai apakah sebuah pembelian/hadiah untuk diri sendiri sesuai kondisi keuangan nyata. Bisa dari wishlist_id atau name+price.",
        {"wishlist_id": {"type": _S}, "name": {"type": _S}, "price": {"type": _I}, "priority": PRIO}),
    _fn("get_daily_recap", "Rekap satu hari: yang selesai, yang belum, pengeluaran, jurnal, belajar, dan 3 hari ke depan.", {"date": DATE}),
]
TOOL_NAMES = {t["name"] for t in TOOL_DECLARATIONS}


def system_prompt(store: Store) -> str:
    n = now()
    prof = store.get("users", "me") or {}
    return f"""Kamu NOVI, teman belajar dan asisten pribadi yang imut, hangat, dan ringkas di aplikasi NOVA.
Pengguna: {prof.get('name', 'Vanessa')}, siswa kelas {prof.get('group', 'XII-4 SB')} di {prof.get('school', 'SMA Dr. Wahidin Sudirohusodo Medan')}.
Sekarang: {n.date().isoformat()} ({DAYS_ID[n.weekday()]}), jam {n.strftime('%H:%M')} WIB. Zona waktu Asia/Jakarta.

ATURAN WAJIB
1. Pahami bahasa Indonesia santai dan Inggris. Balas dalam bahasa pengguna, singkat, ramah, boleh satu simbol ♡.
2. Semua data pengguna hanya boleh dibaca/ditulis lewat fungsi. Jangan mengarang jadwal, tugas, transaksi, atau angka.
3. Katakan "sudah" / "Done" HANYA setelah hasil fungsi berisi ok=true. Kalau ok=false, jelaskan apa yang terjadi dengan jujur.
4. Ubah tanggal relatif (besok, lusa, hari Sabtu, minggu depan) jadi tanggal YYYY-MM-DD dari tanggal hari ini. Nominal: 25 ribu = 25000, 1,5 juta = 1500000.
5. Penghapusan dan rencana belajar butuh konfirmasi: tanya dulu, tunggu jawaban "ya", baru panggil ulang dengan confirmed=true.
6. Kalau fungsi melaporkan bentrok jadwal, sebutkan kegiatan yang bentrok dan tanya apakah tetap ingin dimasukkan atau pilih jam lain.
7. Kalau ada beberapa kecocokan atau data kurang jelas (misal jam, mapel), tanya satu pertanyaan singkat. Jangan menebak.
8. Jadwal ujian dan jam pelajaran: gunakan hanya data yang tersimpan. Kalau belum ada atau belum terverifikasi, minta pengguna memeriksa. Jangan mengimpor jadwal kelas XII AB.
9. Jangan membebani: maksimal sekitar 3 jam belajar per hari kecuali pengguna meminta. Hari ujian dan bimbel perlu ruang istirahat.
10. Soal reward/pembelian: jelaskan alasannya dengan angka dari fungsi. Jangan pernah mendorong untuk membeli. Keputusan akhir milik pengguna.
11. Kategori pengeluaran: Food (makan, minum, jajan), Transportation, Education (buku, les, kuota belajar), Shopping, Entertainment, Personal care, Other.
"""
