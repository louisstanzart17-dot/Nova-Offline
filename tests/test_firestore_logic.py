"""FirestoreStore diuji dengan klien Firestore palsu (di memori). Ini memeriksa LOGIKA kita, bukan layanan Firebase asli."""
from backend.db import FirestoreStore, SQLiteStore


class Snap:
    def __init__(self, ref, data): self.reference, self._d, self.id = ref, data, ref.id
    @property
    def exists(self): return self._d is not None
    def to_dict(self): return dict(self._d) if self._d is not None else None


class Ref:
    def __init__(self, col, id): self.col, self.id = col, id
    def set(self, doc): self.col.docs[self.id] = dict(doc)
    def get(self): return Snap(self, self.col.docs.get(self.id))
    def delete(self): self.col.docs.pop(self.id, None)


class Col:
    def __init__(self): self.docs, self.filters, self.n = {}, [], 0
    def document(self, id=None):
        if id is None:
            self.n += 1; id = f"auto{self.n}"
        return Ref(self, id)
    def where(self, k, op, v):
        c = Col(); c.docs = self.docs; c.filters = [*self.filters, (k, v)]; return c
    def stream(self):
        return [Snap(Ref(self, i), d) for i, d in self.docs.items() if all(d.get(k) == v for k, v in self.filters)]


class FakeFS:
    def __init__(self): self.cols = {}
    def collection(self, name): return self.cols.setdefault(name, Col())


def make():
    s = object.__new__(FirestoreStore); s._fs = FakeFS(); return s


def test_same_behaviour_as_sqlite():
    for store in (make(), SQLiteStore(":memory:")):
        a = store.add("tasks", {"title": "A", "done": False}); b = store.add("tasks", {"title": "B", "done": True}, doc_id="fixed")
        assert store.get("tasks", "fixed")["title"] == "B" and b["id"] == "fixed"
        assert store.update("tasks", a["id"], {"done": True})["done"] is True and store.update("tasks", "nope", {}) is None
        assert {t["title"] for t in store.list("tasks", done=True)} == {"A", "B"}
        assert store.set("users", "me", {"name": "V"})["id"] == "me"
        assert store.delete("tasks", "fixed") is True and store.delete("tasks", "fixed") is False
        store.clear("tasks"); assert store.list("tasks") == []
        try:
            store.add("bukan_koleksi", {}); assert False
        except ValueError:
            pass

def test_toolbox_runs_on_firestore_store():
    from backend.tools import ToolBox
    tb = ToolBox(make())
    assert tb.create_task("PR", date="2026-12-01", time="10:00")["ok"]
    assert tb.add_expense(10000, "Food", "2026-12-01")["ok"]
    assert tb.get_financial_summary("2026-12")["expense"] == 10000
