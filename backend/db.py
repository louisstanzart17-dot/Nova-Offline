"""Lapisan penyimpanan NOVA.

Satu antarmuka (Store) dengan dua implementasi:
  - SQLiteStore    : berjalan langsung tanpa akun apa pun (default, data di data/nova.db)
  - FirestoreStore : dipakai otomatis kalau FIREBASE_CREDENTIALS diisi di .env

Semua modul lain hanya bicara ke Store, jadi pindah database tidak mengubah kode lain.
"""
from __future__ import annotations

import json
import os
import sqlite3
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

COLLECTIONS = [
    "users", "tasks", "events", "goals", "journal_entries", "journal_pages", "journal_assets",
    "income_transactions", "expense_transactions", "budgets", "savings_goals", "wishlists",
    "reward_history", "subjects", "examinations", "study_sessions", "conversations", "messages",
    "notification_settings",
]


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class Store:
    """Antarmuka dokumen sederhana. Setiap dokumen adalah dict dengan kunci 'id'."""

    def add(self, col: str, data: dict, doc_id: Optional[str] = None) -> dict: ...
    def get(self, col: str, doc_id: str) -> Optional[dict]: ...
    def update(self, col: str, doc_id: str, patch: dict) -> Optional[dict]: ...
    def set(self, col: str, doc_id: str, data: dict) -> dict: ...
    def delete(self, col: str, doc_id: str) -> bool: ...
    def list(self, col: str, **equals: Any) -> list[dict]: ...
    def clear(self, col: str) -> None: ...
    kind = "abstract"

    def _check(self, col: str) -> None:
        if col not in COLLECTIONS:
            raise ValueError(f"Koleksi tidak dikenal: {col}")


class SQLiteStore(Store):
    kind = "sqlite"

    def __init__(self, path: str | Path):
        self.path = str(path)
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._db = sqlite3.connect(self.path, check_same_thread=False)
        self._db.execute(
            "CREATE TABLE IF NOT EXISTS docs (col TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (col, id))"
        )
        self._db.commit()

    def add(self, col, data, doc_id=None):
        self._check(col)
        doc_id = doc_id or uuid.uuid4().hex[:16]
        doc = {**data, "id": doc_id, "created_at": now_iso(), "updated_at": now_iso()}
        with self._lock:
            self._db.execute("INSERT OR REPLACE INTO docs VALUES (?,?,?)", (col, doc_id, json.dumps(doc, ensure_ascii=False)))
            self._db.commit()
        return doc

    def get(self, col, doc_id):
        self._check(col)
        with self._lock:
            row = self._db.execute("SELECT data FROM docs WHERE col=? AND id=?", (col, doc_id)).fetchone()
        return json.loads(row[0]) if row else None

    def set(self, col, doc_id, data):
        old = self.get(col, doc_id)
        doc = {**data, "id": doc_id, "created_at": (old or {}).get("created_at", now_iso()), "updated_at": now_iso()}
        with self._lock:
            self._db.execute("INSERT OR REPLACE INTO docs VALUES (?,?,?)", (col, doc_id, json.dumps(doc, ensure_ascii=False)))
            self._db.commit()
        return doc

    def update(self, col, doc_id, patch):
        old = self.get(col, doc_id)
        if old is None:
            return None
        doc = {**old, **patch, "id": doc_id, "updated_at": now_iso()}
        with self._lock:
            self._db.execute("UPDATE docs SET data=? WHERE col=? AND id=?", (json.dumps(doc, ensure_ascii=False), col, doc_id))
            self._db.commit()
        return doc

    def delete(self, col, doc_id):
        self._check(col)
        with self._lock:
            cur = self._db.execute("DELETE FROM docs WHERE col=? AND id=?", (col, doc_id))
            self._db.commit()
        return cur.rowcount > 0

    def list(self, col, **equals):
        self._check(col)
        with self._lock:
            rows = self._db.execute("SELECT data FROM docs WHERE col=?", (col,)).fetchall()
        docs = [json.loads(r[0]) for r in rows]
        for k, v in equals.items():
            docs = [d for d in docs if d.get(k) == v]
        return sorted(docs, key=lambda d: d.get("created_at", ""))

    def clear(self, col):
        self._check(col)
        with self._lock:
            self._db.execute("DELETE FROM docs WHERE col=?", (col,))
            self._db.commit()


class FirestoreStore(Store):
    """Implementasi Firebase Firestore. Dibuat tipis supaya perilakunya sama dengan SQLiteStore."""

    kind = "firestore"

    def __init__(self, credentials: str):
        from google.cloud import firestore  # impor lambat: hanya perlu kalau dipakai
        from google.oauth2 import service_account

        info = json.loads(credentials) if credentials.strip().startswith("{") else json.loads(Path(credentials).read_text())
        creds = service_account.Credentials.from_service_account_info(info)
        self._fs = firestore.Client(project=info["project_id"], credentials=creds)

    def _c(self, col):
        self._check(col)
        return self._fs.collection(col)

    def add(self, col, data, doc_id=None):
        ref = self._c(col).document(doc_id) if doc_id else self._c(col).document()
        doc = {**data, "id": ref.id, "created_at": now_iso(), "updated_at": now_iso()}
        ref.set(doc)
        return doc

    def get(self, col, doc_id):
        snap = self._c(col).document(doc_id).get()
        return snap.to_dict() if snap.exists else None

    def set(self, col, doc_id, data):
        old = self.get(col, doc_id)
        doc = {**data, "id": doc_id, "created_at": (old or {}).get("created_at", now_iso()), "updated_at": now_iso()}
        self._c(col).document(doc_id).set(doc)
        return doc

    def update(self, col, doc_id, patch):
        old = self.get(col, doc_id)
        if old is None:
            return None
        doc = {**old, **patch, "id": doc_id, "updated_at": now_iso()}
        self._c(col).document(doc_id).set(doc)
        return doc

    def delete(self, col, doc_id):
        ref = self._c(col).document(doc_id)
        existed = ref.get().exists
        ref.delete()
        return existed

    def list(self, col, **equals):
        q = self._c(col)
        for k, v in equals.items():
            q = q.where(k, "==", v)
        docs = [s.to_dict() for s in q.stream()]
        return sorted(docs, key=lambda d: d.get("created_at", ""))

    def clear(self, col):
        for s in self._c(col).stream():
            s.reference.delete()


def get_store() -> Store:
    cred = os.getenv("FIREBASE_CREDENTIALS", "").strip()
    if cred:
        return FirestoreStore(cred)
    return SQLiteStore(Path(os.getenv("DATA_DIR", "data")) / "nova.db")
