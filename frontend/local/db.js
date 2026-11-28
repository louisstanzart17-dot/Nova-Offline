/* NOVA offline: penyimpanan di HP (IndexedDB) dengan cache memori. Antarmuka sama dengan Store di backend/db.py. */
(function (G) {
  'use strict';
  const L = (G.NovaLocal = G.NovaLocal || {});
  const COLLECTIONS = [
    'users', 'tasks', 'events', 'goals', 'journal_entries', 'journal_pages', 'journal_assets',
    'income_transactions', 'expense_transactions', 'budgets', 'savings_goals', 'wishlists',
    'reward_history', 'subjects', 'examinations', 'study_sessions', 'conversations', 'messages',
    'notification_settings',
  ];
  const mem = {}, seqOf = new Map();
  COLLECTIONS.forEach(c => { mem[c] = new Map(); });
  let seq = 0, db = null, chain = Promise.resolve();
  const nowIso = () => new Date().toISOString().slice(0, 19) + '+00:00';
  const uid = () => (G.crypto && G.crypto.randomUUID ? G.crypto.randomUUID().replace(/-/g, '') : (Math.random().toString(16).slice(2) + Date.now().toString(16)).padEnd(16, '0')).slice(0, 16);
  const clone = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
  const check = c => { if (!mem[c]) throw new Error('Koleksi tidak dikenal: ' + c); };

  const run = fn => { chain = chain.then(() => fn()).catch(e => { L.persistError = (e && e.message) || String(e); }); return chain; };
  const tx = (names, mode, fn) => new Promise((res, rej) => { const t = db.transaction(names, mode); fn(t); t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  const putDoc = (col, doc) => { if (!db) return; const s = seqOf.get(col + '/' + doc.id); run(() => tx(['docs'], 'readwrite', t => t.objectStore('docs').put({ k: col + '/' + doc.id, col, id: doc.id, seq: s, data: doc }))); };
  const delDoc = (col, id) => { if (!db) return; run(() => tx(['docs'], 'readwrite', t => t.objectStore('docs').delete(col + '/' + id))); };
  const getAll = name => new Promise((res, rej) => { const r = db.transaction([name], 'readonly').objectStore(name).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const bump = (col, id) => { seqOf.set(col + '/' + id, ++seq); };

  const store = {
    kind: 'local',
    add(col, data, id) {
      check(col); id = id || uid();
      const doc = { ...clone(data), id, created_at: nowIso(), updated_at: nowIso() };
      mem[col].delete(id); mem[col].set(id, doc); bump(col, id); putDoc(col, doc); return clone(doc);
    },
    get(col, id) { check(col); const d = mem[col].get(id); return d ? clone(d) : null; },
    set(col, id, data) {
      check(col); const old = mem[col].get(id);
      const doc = { ...clone(data), id, created_at: (old && old.created_at) || nowIso(), updated_at: nowIso() };
      mem[col].delete(id); mem[col].set(id, doc); bump(col, id); putDoc(col, doc); return clone(doc);
    },
    restore(col, doc) { // dipakai saat memulihkan cadangan: mempertahankan created_at asli
      check(col); const d = clone(doc); mem[col].delete(d.id); mem[col].set(d.id, d); bump(col, d.id); putDoc(col, d); return clone(d);
    },
    update(col, id, patch) {
      check(col); const old = mem[col].get(id); if (!old) return null;
      const doc = { ...old, ...clone(patch), id, updated_at: nowIso() };
      mem[col].set(id, doc); putDoc(col, doc); return clone(doc);
    },
    delete(col, id) { check(col); const had = mem[col].delete(id); seqOf.delete(col + '/' + id); if (had) delDoc(col, id); return had; },
    list(col, equals) {
      check(col); let docs = [...mem[col].values()];
      if (equals) for (const [k, v] of Object.entries(equals)) docs = docs.filter(d => d[k] === v);
      return docs.map(clone).sort((a, b) => ((a.created_at || '') < (b.created_at || '') ? -1 : (a.created_at || '') > (b.created_at || '') ? 1 : 0));
    },
    clear(col) { check(col); [...mem[col].keys()].forEach(id => store.delete(col, id)); },
  };

  /* ---- berkas gambar jurnal: disimpan sebagai Blob, ditampilkan lewat object URL ---- */
  const urls = new Map(), blobs = new Map();
  const files = {
    register(name, blob) { if (urls.has(name)) { try { URL.revokeObjectURL(urls.get(name)); } catch { } } blobs.set(name, blob); try { urls.set(name, URL.createObjectURL(blob)); } catch { } },
    async save(name, blob, type) { files.register(name, blob); if (db) await run(() => tx(['files'], 'readwrite', t => t.objectStore('files').put({ name, blob, type }))); },
    async remove(name) { const u = urls.get(name); if (u) { try { URL.revokeObjectURL(u); } catch { } } urls.delete(name); blobs.delete(name); if (db) await run(() => tx(['files'], 'readwrite', t => t.objectStore('files').delete(name))); },
    has: name => blobs.has(name),
    blob: name => blobs.get(name),
    names: () => [...blobs.keys()],
    /* '/api/files/abc.png' -> blob:...#/api/files/abc.png (fragmen menjaga jalur asli agar tersimpan relatif di kanvas) */
    url(p) { const m = /\/api\/files\/([A-Za-z0-9.]+)/.exec(p || ''); if (!m || !urls.has(m[1])) return p; return urls.get(m[1]) + '#/api/files/' + m[1]; },
  };

  L.COLLECTIONS = COLLECTIONS; L.store = store; L.files = files; L.fileUrl = files.url; L.uid = uid; L.nowIso = nowIso;
  L.init = async function () {
    if (G.indexedDB) {
      try {
        db = await new Promise((res, rej) => {
          const r = G.indexedDB.open('nova-local', 1);
          r.onupgradeneeded = () => { r.result.createObjectStore('docs', { keyPath: 'k' }); r.result.createObjectStore('files', { keyPath: 'name' }); };
          r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('Penyimpanan terkunci oleh tab lain.'));
        });
        const all = (await getAll('docs')).sort((a, b) => (a.seq || 0) - (b.seq || 0));
        for (const r of all) if (mem[r.col]) { mem[r.col].set(r.id, r.data); seqOf.set(r.k, r.seq || 0); seq = Math.max(seq, r.seq || 0); }
        for (const f of await getAll('files')) files.register(f.name, f.blob);
      } catch (e) { db = null; L.persistError = e.message; }
    }
    try { if (G.navigator && navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch { }
    L.persistent = !!db;
  };
  L.flush = () => chain;
  /* hanya untuk pengujian */
  L._reset = () => { COLLECTIONS.forEach(c => mem[c].clear()); seqOf.clear(); blobs.clear(); urls.clear(); };
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof globalThis !== 'undefined' ? globalThis : window);
