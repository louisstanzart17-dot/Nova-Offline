"""NOVA 2.0 — server FastAPI. Jalankan: uvicorn backend.main:app --reload"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Optional

from fastapi import APIRouter, Depends, FastAPI, File, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ValidationError

from . import academic, finance, notify
from .db import COLLECTIONS, Store, get_store
from .gemini import GeminiClient, GeminiError, LLM, run_chat
from .schedule import calendar_map, find_conflicts, today_str
from .schemas import MODELS, NotificationSettings, Profile
from .tools import ToolBox

ROOT = Path(__file__).resolve().parent.parent
MAX_UPLOAD = 8 * 1024 * 1024
IMAGE_MAGIC = {b"\x89PNG\r\n\x1a\n": "image/png", b"\xff\xd8\xff": "image/jpeg", b"GIF8": "image/gif", b"RIFF": "image/webp"}


def load_env(path: Path = ROOT / ".env") -> None:
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


# ---------- autentikasi sederhana (satu pengguna, kode sandi) ----------
class Auth:
    def __init__(self):
        self.passcode = os.getenv("NOVA_PASSCODE", "")
        self.secret = (os.getenv("NOVA_SECRET") or secrets.token_hex(32)).encode()
        self.fails: dict[str, list[float]] = {}

    @property
    def enabled(self) -> bool:
        return bool(self.passcode)

    def make_token(self, days: int = 30) -> str:
        payload = base64.urlsafe_b64encode(json.dumps({"exp": int(time.time()) + days * 86400}).encode()).decode()
        sig = hmac.new(self.secret, payload.encode(), hashlib.sha256).hexdigest()
        return f"{payload}.{sig}"

    def check_token(self, token: str) -> bool:
        try:
            payload, sig = token.rsplit(".", 1)
            good = hmac.new(self.secret, payload.encode(), hashlib.sha256).hexdigest()
            if not hmac.compare_digest(sig, good):
                return False
            return json.loads(base64.urlsafe_b64decode(payload))["exp"] > time.time()
        except Exception:
            return False

    def throttle(self, ip: str) -> None:
        now_ = time.time()
        recent = [t for t in self.fails.get(ip, []) if now_ - t < 60]
        self.fails[ip] = recent
        if len(recent) >= 5:
            raise HTTPException(429, "Terlalu banyak percobaan. Tunggu satu menit.")


class LoginBody(BaseModel):
    passcode: str


class ChatBody(BaseModel):
    message: str
    conversation_id: Optional[str] = None


class PlanBody(BaseModel):
    subject: str
    total_minutes: int
    date_from: Optional[str] = None
    date_to: Optional[str] = None
    preferred_start: str = "16:00"
    confirmed: bool = False


class EvalBody(BaseModel):
    wishlist_id: Optional[str] = None
    name: Optional[str] = None
    price: Optional[int] = None
    priority: str = "normal"


def create_app(store: Store | None = None, llm: LLM | None = None) -> FastAPI:
    load_env()
    store = store or get_store()
    llm = llm or GeminiClient()
    auth = Auth()
    upload_dir = Path(os.getenv("DATA_DIR", ROOT / "data")) / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    bucket = _open_bucket()
    @asynccontextmanager
    async def lifespan(_app):
        academic.seed_academic(store)
        yield

    app = FastAPI(title="NOVA 2.0", version="2.0.0", lifespan=lifespan)
    app.state.store, app.state.llm, app.state.auth = store, llm, auth

    origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost,https://localhost,capacitor://localhost,http://localhost:8000").split(",") if o.strip()]
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"])

    def guard(request: Request) -> None:
        if not auth.enabled:
            return
        header = request.headers.get("authorization", "")
        token = header[7:] if header.lower().startswith("bearer ") else request.query_params.get("t", "")
        if not token or not auth.check_token(token):
            raise HTTPException(401, "Perlu masuk dengan kode sandi.")

    api = APIRouter(prefix="/api")
    secured = APIRouter(prefix="/api", dependencies=[Depends(guard)])

    @api.get("/health")
    def health():
        return {"ok": True, "storage": store.kind, "files": "firebase-storage" if bucket else "local",
                "auth_required": auth.enabled, "gemini_configured": bool(getattr(llm, "configured", True)),
                "gemini_model": getattr(llm, "model", "scripted")}

    @api.post("/login")
    def login(body: LoginBody, request: Request):
        ip = request.client.host if request.client else "?"
        if not auth.enabled:
            return {"token": "", "auth_required": False}
        auth.throttle(ip)
        if not hmac.compare_digest(body.passcode.encode(), auth.passcode.encode()):
            auth.fails.setdefault(ip, []).append(time.time())
            raise HTTPException(401, "Kode sandi salah.")
        return {"token": auth.make_token(), "auth_required": True}

    # ---------- profil & pengaturan ----------
    @secured.get("/profile")
    def get_profile():
        return store.get("users", "me") or store.set("users", "me", Profile().model_dump())

    @secured.put("/profile")
    def put_profile(body: Profile):
        return store.update("users", "me", body.model_dump()) or store.set("users", "me", body.model_dump())

    @secured.get("/notification-settings")
    def get_ns():
        return notify.get_settings(store)

    @secured.put("/notification-settings")
    def put_ns(body: NotificationSettings):
        return store.set("notification_settings", "me", body.model_dump())

    @secured.get("/notifications/plan")
    def plan(days: int = Query(14, ge=1, le=30)):
        return notify.build_plan(store, days)

    # ---------- kalender, keuangan, akademik ----------
    @secured.get("/calendar")
    def calendar(start: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"), end: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$")):
        if end < start:
            raise HTTPException(422, "Tanggal akhir lebih awal dari tanggal awal.")
        return {"start": start, "end": end, "days": calendar_map(store, start, end)}

    @secured.get("/conflicts")
    def conflicts(date: str, start: str, minutes: int = 60, exclude_id: Optional[str] = None):
        return {"conflicts": find_conflicts(store, date, start, minutes, exclude_id=exclude_id)}

    @secured.get("/finance/summary")
    def fin_summary(month: Optional[str] = Query(None, pattern=r"^\d{4}-\d{2}$")):
        return finance.summary(store, month)

    @secured.post("/finance/evaluate")
    def fin_eval(body: EvalBody):
        res = ToolBox(store).evaluate_reward(body.wishlist_id, body.name, body.price, body.priority)
        if not res.get("ok"):
            raise HTTPException(422, res.get("error", "Gagal menilai."))
        return res

    @secured.get("/recap")
    def recap(date: Optional[str] = None):
        return ToolBox(store).get_daily_recap(date)

    @secured.get("/academic/overview")
    def acad():
        return academic.overview(store)

    @secured.post("/study-plan")
    def study_plan(body: PlanBody):
        """Rencana belajar tanpa Gemini: usulan dulu (confirmed=false), simpan bila confirmed=true."""
        return ToolBox(store).create_study_plan(**body.model_dump(exclude_none=True))

    @secured.post("/gemini/check")
    def gemini_check():
        """Uji koneksi nyata ke Gemini (satu pesan kecil, tanpa menyentuh data)."""
        try:
            resp = llm.generate([{"role": "user", "parts": [{"text": "Balas hanya dengan kata: OK"}]}], "Kamu pemeriksa koneksi.", [])
            text = "".join(p.get("text", "") for p in (resp.get("candidates") or [{}])[0].get("content", {}).get("parts", []))
            return {"ok": True, "model": getattr(llm, "model", "?"), "reply": text.strip()[:40]}
        except GeminiError as e:
            return {"ok": False, "model": getattr(llm, "model", "?"), "error": str(e)}
        except Exception as e:  # pragma: no cover
            return {"ok": False, "error": f"{type(e).__name__}: {e}"}

    # ---------- Gemini ----------
    @secured.post("/chat")
    def chat(body: ChatBody):
        try:
            return run_chat(store, llm, body.message, body.conversation_id)
        except ValueError as e:
            raise HTTPException(422, str(e))
        except GeminiError as e:
            raise HTTPException(502, str(e))

    @secured.get("/conversations/{cid}/messages")
    def messages(cid: str):
        return store.list("messages", conversation_id=cid)

    @secured.get("/conversations")
    def conversations():
        return list(reversed(store.list("conversations")))[:30]

    # ---------- unggah gambar ----------
    @secured.post("/upload")
    async def upload(file: UploadFile = File(...), entry_id: str = ""):
        data = await file.read(MAX_UPLOAD + 1)
        if len(data) > MAX_UPLOAD:
            raise HTTPException(413, "Gambar terlalu besar (maksimal 8 MB).")
        ctype = next((v for k, v in IMAGE_MAGIC.items() if data.startswith(k)), None)
        if ctype == "image/webp" and data[8:12] != b"WEBP":
            ctype = None
        if not ctype:
            raise HTTPException(415, "Hanya gambar PNG, JPG, GIF, atau WebP.")
        fid = uuid.uuid4().hex
        ext = {"image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp"}[ctype]
        if bucket:
            bucket.blob(f"journal/{fid}.{ext}").upload_from_string(data, content_type=ctype)
        else:
            (upload_dir / f"{fid}.{ext}").write_bytes(data)
        asset = store.add("journal_assets", {"entry_id": entry_id, "file_id": f"{fid}.{ext}", "name": (file.filename or "")[:80],
                                             "content_type": ctype, "url": f"/api/files/{fid}.{ext}"}, doc_id=fid)
        return asset

    @secured.get("/journal-assets")
    def list_assets(entry_id: Optional[str] = None):
        return store.list("journal_assets", entry_id=entry_id) if entry_id else store.list("journal_assets")

    @secured.get("/files/{name}")
    def get_file(name: str):
        if not name.replace(".", "").isalnum():
            raise HTTPException(404)
        if bucket:
            blob = bucket.blob(f"journal/{name}")
            if not blob.exists():
                raise HTTPException(404)
            return Response(blob.download_as_bytes(), media_type=blob.content_type or "application/octet-stream")
        p = upload_dir / name
        if not p.is_file():
            raise HTTPException(404)
        return FileResponse(p)

    # ---------- cadangan ----------
    @secured.get("/export")
    def export():
        dump = {c: store.list(c) for c in COLLECTIONS}
        return JSONResponse(dump, headers={"Content-Disposition": f'attachment; filename="nova-backup-{today_str()}.json"'})

    @secured.post("/import")
    def import_(dump: dict[str, Any]):
        n = 0
        for col, docs in dump.items():
            if col not in COLLECTIONS or not isinstance(docs, list):
                continue
            for doc in docs:
                if isinstance(doc, dict) and doc.get("id"):
                    store.set(col, str(doc["id"]), {k: v for k, v in doc.items() if k != "id"})
                    n += 1
        return {"ok": True, "restored": n}

    def _remove_file(name: str):
        if not name or not name.replace(".", "").isalnum():
            return
        try:
            if bucket:
                bucket.blob(f"journal/{name}").delete()
            else:
                (upload_dir / name).unlink(missing_ok=True)
        except Exception:
            pass

    # ---------- CRUD generik (data divalidasi per koleksi) ----------
    def crud(col: str):
        model = MODELS[col]
        r = APIRouter(prefix=f"/{col.replace('_', '-')}")

        def validate(data: dict) -> dict:
            try:
                return model(**data).model_dump()
            except ValidationError as e:
                raise HTTPException(422, "; ".join(f"{'.'.join(map(str, x['loc']))}: {x['msg']}" for x in e.errors()))

        @r.get("")
        def list_(request: Request):
            q = {k: v for k, v in request.query_params.items() if k not in ("t", "date_from", "date_to")}
            docs = [x for x in store.list(col) if all(str(x.get(k)) == v for k, v in q.items())]
            f, t = request.query_params.get("date_from"), request.query_params.get("date_to")
            if f or t:
                docs = [x for x in docs if x.get("date") and (not f or x["date"] >= f) and (not t or x["date"] <= t)]
            return docs

        @r.post("", status_code=201)
        def create(body: dict[str, Any]):
            data = validate(body)
            if col == "journal_entries" and any(j["date"] == data["date"] for j in store.list(col)):
                raise HTTPException(409, "Jurnal untuk tanggal ini sudah ada.")
            if col == "budgets" and any(b["month"] == data["month"] for b in store.list(col)):
                raise HTTPException(409, "Budget bulan ini sudah ada. Ubah yang sudah ada.")
            doc = store.add(col, data)
            if col == "journal_entries":
                store.add("journal_pages", {**MODELS["journal_pages"](entry_id=doc["id"]).model_dump()})
            return doc

        @r.get("/{doc_id}")
        def read(doc_id: str):
            doc = store.get(col, doc_id)
            if not doc:
                raise HTTPException(404, "Tidak ditemukan.")
            return doc

        @r.patch("/{doc_id}")
        def patch(doc_id: str, body: dict[str, Any]):
            old = store.get(col, doc_id)
            if not old:
                raise HTTPException(404, "Tidak ditemukan.")
            body = {k: v for k, v in body.items() if k not in ("id", "created_at", "updated_at")}
            return store.update(col, doc_id, validate({**old, **body}))

        @r.delete("/{doc_id}")
        def delete(doc_id: str):
            if not store.get(col, doc_id):
                raise HTTPException(404, "Tidak ditemukan.")
            if col == "journal_entries":
                for p in store.list("journal_pages", entry_id=doc_id):
                    store.delete("journal_pages", p["id"])
                for a in store.list("journal_assets", entry_id=doc_id):
                    _remove_file(a.get("file_id", ""))
                    store.delete("journal_assets", a["id"])
            store.delete(col, doc_id)
            return {"ok": True}

        return r

    for col in MODELS:
        secured.include_router(crud(col))

    app.include_router(api)
    app.include_router(secured)

    frontend = ROOT / "frontend"
    if frontend.exists():
        app.mount("/", StaticFiles(directory=frontend, html=True), name="frontend")
    return app


def _open_bucket():
    name, cred = os.getenv("FIREBASE_STORAGE_BUCKET", "").strip(), os.getenv("FIREBASE_CREDENTIALS", "").strip()
    if not (name and cred):
        return None
    from google.cloud import storage
    from google.oauth2 import service_account

    info = json.loads(cred) if cred.startswith("{") else json.loads(Path(cred).read_text())
    client = storage.Client(project=info["project_id"], credentials=service_account.Credentials.from_service_account_info(info))
    return client.bucket(name)


load_env()
app = create_app()
