"""Klien Gemini (REST) + loop function calling. Kunci API hanya ada di server (env GEMINI_API_KEY)."""
from __future__ import annotations

import os
from typing import Any, Protocol

import httpx

from .db import Store
from .tools import TOOL_DECLARATIONS, ToolBox, system_prompt

MAX_STEPS = 6
HISTORY_LIMIT = 20


class LLM(Protocol):
    def generate(self, contents: list[dict], system: str, tools: list[dict]) -> dict: ...


class GeminiError(Exception):
    pass


class GeminiClient:
    """Memanggil generateContent. Tidak pernah mengirim kunci ke browser."""

    # Nama model Gemini cepat berganti. Urutan coba: GEMINI_MODEL, lalu cadangan ini bila model tidak ditemukan (404).
    FALLBACKS = ["gemini-3.5-flash", "gemini-3.6-flash", "gemini-2.5-flash"]

    def __init__(self, api_key: str | None = None, model: str | None = None, timeout: float = 40.0):
        self.api_key = api_key or os.getenv("GEMINI_API_KEY", "")
        self.model = model or os.getenv("GEMINI_MODEL", "") or self.FALLBACKS[0]
        self.timeout = timeout

    @property
    def configured(self) -> bool:
        return bool(self.api_key)

    def generate(self, contents, system, tools):
        if not self.api_key:
            raise GeminiError("GEMINI_API_KEY belum diisi di file .env server.")
        body = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": contents,
            "generationConfig": {"temperature": 0.4, "maxOutputTokens": 1024},
        }
        if tools:
            body["tools"] = [{"functionDeclarations": tools}]
            body["toolConfig"] = {"functionCallingConfig": {"mode": "AUTO"}}
        tried = []
        for model in dict.fromkeys([self.model, *self.FALLBACKS]):
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            try:
                r = httpx.post(url, json=body, headers={"x-goog-api-key": self.api_key}, timeout=self.timeout)
            except httpx.HTTPError as e:
                raise GeminiError(f"Tidak bisa menghubungi Gemini: {e}") from e
            if r.status_code == 404:  # model tidak ada lagi -> coba cadangan
                tried.append(model)
                continue
            if r.status_code != 200:
                msg = ""
                try:
                    msg = r.json().get("error", {}).get("message", "")
                except Exception:
                    pass
                raise GeminiError(f"Gemini membalas {r.status_code}. {msg[:200]}")
            if model != self.model:
                self.model = model  # ingat model yang berhasil
            return r.json()
        raise GeminiError("Model Gemini tidak ditemukan: " + ", ".join(tried) + ". Isi GEMINI_MODEL dengan nama model yang tersedia di ai.google.dev.")


def _parts(resp: dict) -> list[dict]:
    cands = resp.get("candidates") or []
    if not cands:
        reason = (resp.get("promptFeedback") or {}).get("blockReason")
        raise GeminiError("Gemini tidak memberi jawaban" + (f" ({reason})." if reason else "."))
    return (cands[0].get("content") or {}).get("parts") or []


def run_chat(store: Store, llm: LLM, user_text: str, conversation_id: str | None = None) -> dict:
    """Satu giliran percakapan. Mengembalikan balasan + daftar aksi yang BENAR-BENAR dijalankan di database."""
    user_text = (user_text or "").strip()
    if not user_text:
        raise ValueError("Pesan kosong.")
    if len(user_text) > 2000:
        raise ValueError("Pesan terlalu panjang (maksimal 2000 karakter).")

    if conversation_id and store.get("conversations", conversation_id):
        conv = store.get("conversations", conversation_id)
    else:
        conv = store.add("conversations", {"title": user_text[:40]})

    history = [m for m in store.list("messages", conversation_id=conv["id"])][-HISTORY_LIMIT:]
    contents: list[dict] = [{"role": m["role"], "parts": [{"text": m["text"]}]} for m in history if m.get("text")]
    contents.append({"role": "user", "parts": [{"text": user_text}]})
    store.add("messages", {"conversation_id": conv["id"], "role": "user", "text": user_text})

    toolbox = ToolBox(store)
    system = system_prompt(store)
    actions: list[dict] = []
    reply = ""

    for _ in range(MAX_STEPS):
        resp = llm.generate(contents, system, TOOL_DECLARATIONS)
        parts = _parts(resp)
        calls = [p["functionCall"] for p in parts if "functionCall" in p]
        if not calls:
            reply = "".join(p.get("text", "") for p in parts).strip()
            break
        contents.append({"role": "model", "parts": parts})
        responses = []
        for c in calls:
            result = toolbox.call(c["name"], c.get("args") or {})
            actions.append({"name": c["name"], "args": c.get("args") or {}, "result": result})
            responses.append({"functionResponse": {"name": c["name"], "response": {"result": result}}})
        contents.append({"role": "user", "parts": responses})
    else:
        reply = "Maaf, aku butuh terlalu banyak langkah untuk ini. Coba pecah jadi permintaan yang lebih kecil ya."

    if not reply:
        reply = "Aku belum punya jawaban untuk itu. Bisa dijelaskan lagi?"
    store.add("messages", {"conversation_id": conv["id"], "role": "model", "text": reply,
                           "actions": [{"name": a["name"], "ok": bool(a["result"].get("ok"))} for a in actions]})
    return {"conversation_id": conv["id"], "reply": reply, "actions": actions}


class ScriptedLLM:
    """Pengganti Gemini untuk pengujian: memutar balasan yang sudah ditentukan, tanpa jaringan."""

    def __init__(self, script: list[dict]):
        self.script = list(script)
        self.calls: list[dict[str, Any]] = []

    def generate(self, contents, system, tools):
        self.calls.append({"contents": contents, "system": system, "n_tools": len(tools)})
        if not self.script:
            return {"candidates": [{"content": {"parts": [{"text": "(skrip habis)"}]}}]}
        return self.script.pop(0)


def fc(name: str, **args) -> dict:
    return {"candidates": [{"content": {"parts": [{"functionCall": {"name": name, "args": args}}]}}]}


def say(text: str) -> dict:
    return {"candidates": [{"content": {"parts": [{"text": text}]}}]}
