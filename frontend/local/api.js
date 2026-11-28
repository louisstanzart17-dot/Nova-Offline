/* NOVA offline: router yang meniru /api milik server (padanan main.py), semuanya berjalan di dalam aplikasi. */
(function (G) {
  'use strict';
  const L = (G.NovaLocal = G.NovaLocal || {});
  const store = L.store, MAX_UPLOAD = 8 * 1024 * 1024;
  const http = (status, detail) => { const e = new Error(detail); e.status = status; e.detail = detail; return e; };
  const RE = { date: /^\d{4}-\d{2}-\d{2}$/, month: /^\d{4}-\d{2}$/ };
  const pyStr = v => (v === true ? 'True' : v === false ? 'False' : v === null || v === undefined ? 'None' : String(v));
  const need = (cond, msg) => { if (!cond) throw http(422, msg); };

  async function sniff(file) {
    const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const at = (arr, off = 0) => arr.every((x, i) => b[off + i] === x);
    if (at([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])) return ['image/png', 'png'];
    if (at([0xFF, 0xD8, 0xFF])) return ['image/jpeg', 'jpg'];
    if (at([0x47, 0x49, 0x46, 0x38])) return ['image/gif', 'gif'];
    if (at([0x52, 0x49, 0x46, 0x46]) && at([0x57, 0x45, 0x42, 0x50], 8)) return ['image/webp', 'webp'];
    return null;
  }
  const blobToDataUrl = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  const dataUrlToBlob = async u => (await fetch(u)).blob();

  function crud(method, col, id, q, body) {
    const model = L.schema.validate;
    const validate = data => { const r = model(col, data); if (r.error) throw http(422, r.error); return r.value; };
    if (method === 'GET' && !id) {
      const eq = Object.entries(q).filter(([k]) => !['t', 'date_from', 'date_to'].includes(k));
      let docs = store.list(col).filter(x => eq.every(([k, v]) => pyStr(x[k]) === v));
      if (q.date_from || q.date_to) docs = docs.filter(x => x.date && (!q.date_from || x.date >= q.date_from) && (!q.date_to || x.date <= q.date_to));
      return docs;
    }
    if (method === 'POST' && !id) {
      const data = validate(body || {});
      if (col === 'journal_entries' && store.list(col).some(j => j.date === data.date)) throw http(409, 'Jurnal untuk tanggal ini sudah ada.');
      if (col === 'budgets' && store.list(col).some(b => b.month === data.month)) throw http(409, 'Budget bulan ini sudah ada. Ubah yang sudah ada.');
      const doc = store.add(col, data);
      if (col === 'journal_entries') store.add('journal_pages', L.schema.validate('journal_pages', { entry_id: doc.id }).value);
      return doc;
    }
    const doc = store.get(col, id);
    if (!doc) throw http(404, 'Tidak ditemukan.');
    if (method === 'GET') return doc;
    if (method === 'PATCH') {
      const patch = {}; Object.entries(body || {}).forEach(([k, v]) => { if (!['id', 'created_at', 'updated_at'].includes(k)) patch[k] = v; });
      return store.update(col, id, validate({ ...doc, ...patch }));
    }
    if (method === 'DELETE') {
      if (col === 'journal_entries') {
        store.list('journal_pages', { entry_id: id }).forEach(p => store.delete('journal_pages', p.id));
        store.list('journal_assets', { entry_id: id }).forEach(a => { if (a.file_id) L.files.remove(a.file_id); store.delete('journal_assets', a.id); });
      }
      store.delete(col, id);
      return { ok: true };
    }
    throw http(405, 'Metode tidak didukung.');
  }

  /* request(method, '/path?query', body) -> data JSON; melempar Error{status, detail} bila gagal */
  L.request = async function (method, rawPath, body) {
    await L.ready;
    const [p, qs] = rawPath.split('?'), q = Object.fromEntries(new URLSearchParams(qs || '')), parts = p.split('/').filter(Boolean);
    const first = parts[0], tb = () => new L.ToolBox(store);
    try {
      if (p === '/health' && method === 'GET') return { ok: true, storage: 'perangkat (offline)', files: 'perangkat', auth_required: false, gemini_configured: L.llm.configured === undefined ? true : !!L.llm.configured, gemini_model: L.llm.getModel ? L.llm.getModel() : 'scripted', persistent: !!L.persistent };
      if (p === '/profile') {
        if (method === 'GET') return store.get('users', 'me') || store.set('users', 'me', L.schema.validate('users', {}).value);
        if (method === 'PUT') { const r = L.schema.validate('users', body || {}); if (r.error) throw http(422, r.error); return store.update('users', 'me', r.value) || store.set('users', 'me', r.value); }
      }
      if (p === '/notification-settings') {
        if (method === 'GET') return L.notifySettings(store);
        if (method === 'PUT') { const r = L.schema.validate('notification_settings', body || {}); if (r.error) throw http(422, r.error); return store.set('notification_settings', 'me', r.value); }
      }
      if (p === '/notifications/plan' && method === 'GET') { const days = q.days === undefined ? 14 : parseInt(q.days); need(days >= 1 && days <= 30, 'days harus antara 1 dan 30'); return L.buildPlan(store, days); }
      if (p === '/calendar' && method === 'GET') {
        need(RE.date.test(q.start || '') && RE.date.test(q.end || ''), 'start dan end wajib berformat YYYY-MM-DD');
        need(q.end >= q.start, 'Tanggal akhir lebih awal dari tanggal awal.');
        return { start: q.start, end: q.end, days: L.calendarMap(store, q.start, q.end) };
      }
      if (p === '/conflicts' && method === 'GET') { need(q.date && q.start, 'date dan start wajib diisi'); return { conflicts: L.findConflicts(store, q.date, q.start, q.minutes ? parseInt(q.minutes) : 60, null, q.exclude_id || null) }; }
      if (p === '/finance/summary' && method === 'GET') { need(!q.month || RE.month.test(q.month), 'month harus berformat YYYY-MM'); return L.financeSummary(store, q.month); }
      if (p === '/finance/evaluate' && method === 'POST') { const r = tb().evaluate_reward({ wishlist_id: body.wishlist_id || undefined, name: body.name || undefined, price: body.price || undefined, priority: body.priority || 'normal' }); if (!r.ok) throw http(422, r.error || 'Gagal menilai.'); return r; }
      if (p === '/recap' && method === 'GET') return tb().get_daily_recap({ date: q.date || undefined });
      if (p === '/academic/overview' && method === 'GET') return L.academicOverview(store);
      if (p === '/study-plan' && method === 'POST') { need(body && body.subject && Number.isInteger(+body.total_minutes), 'subject dan total_minutes wajib diisi'); const b = { ...body }; Object.keys(b).forEach(k => (b[k] === null ? delete b[k] : 0)); b.total_minutes = +b.total_minutes; return tb().create_study_plan(b); }
      if (p === '/gemini/check' && method === 'POST') {
        try {
          const resp = await L.llm.generate([{ role: 'user', parts: [{ text: 'Balas hanya dengan kata: OK' }] }], 'Kamu pemeriksa koneksi.', []);
          const text = (((resp.candidates || [{}])[0].content || {}).parts || []).map(x => x.text || '').join('');
          return { ok: true, model: L.llm.getModel ? L.llm.getModel() : '?', reply: text.trim().slice(0, 40) };
        } catch (e) { return { ok: false, model: L.llm.getModel ? L.llm.getModel() : '?', error: e.message }; }
      }
      if (p === '/chat' && method === 'POST') {
        try { return await L.runChat(store, L.llm, (body || {}).message, (body || {}).conversation_id); }
        catch (e) { if (e instanceof L.GeminiError) throw http(502, e.message); throw e; }
      }
      if (p === '/conversations' && method === 'GET') return store.list('conversations').reverse().slice(0, 30);
      if (first === 'conversations' && parts[2] === 'messages' && method === 'GET') return store.list('messages', { conversation_id: parts[1] });
      if (p === '/upload' && method === 'POST') {
        const file = body && body.get && body.get('file');
        need(file, 'Berkas gambar wajib dikirim.');
        if (file.size > MAX_UPLOAD) throw http(413, 'Gambar terlalu besar (maksimal 8 MB).');
        const kind = await sniff(file); if (!kind) throw http(415, 'Hanya gambar PNG, JPG, GIF, atau WebP.');
        const fid = L.uid() + L.uid().slice(0, 8), name = `${fid}.${kind[1]}`;
        await L.files.save(name, file.slice(0, file.size, kind[0]), kind[0]);
        return store.add('journal_assets', { entry_id: q.entry_id || '', file_id: name, name: (file.name || '').slice(0, 80), content_type: kind[0], url: `/api/files/${name}` }, fid);
      }
      if (p === '/journal-assets' && method === 'GET') return q.entry_id ? store.list('journal_assets', { entry_id: q.entry_id }) : store.list('journal_assets');
      if (p === '/export' && method === 'GET') return await L.exportAll();
      if (p === '/import' && method === 'POST') return await L.importAll(body);
      const col = (first || '').replace(/-/g, '_');
      if (L.schema.MODELS.includes(col) && parts.length <= 2) return crud(method, col, parts[1], q, body);
      throw http(404, 'Tidak ditemukan.');
    } catch (e) { if (e.status) throw e; throw http(500, e && e.message ? e.message : 'Terjadi kesalahan.'); }
  };

  L.exportAll = async function () {
    const dump = {}; L.COLLECTIONS.forEach(c => { dump[c] = store.list(c); });
    const fl = {};
    for (const name of L.files.names()) { const b = L.files.blob(name); fl[name] = { type: b.type, data: await blobToDataUrl(b) }; }
    dump._files = fl; dump._format = 'nova-offline-1';
    return dump;
  };
  L.importAll = async function (dump) {
    if (!dump || typeof dump !== 'object') throw http(422, 'File cadangan tidak valid.');
    let n = 0;
    for (const [col, docs] of Object.entries(dump)) {
      if (!L.COLLECTIONS.includes(col) || !Array.isArray(docs)) continue;
      for (const doc of docs) if (doc && typeof doc === 'object' && doc.id) { store.restore(col, { ...doc, id: String(doc.id) }); n++; }
    }
    for (const [name, f] of Object.entries(dump._files || {})) {
      if (!/^[A-Za-z0-9.]+$/.test(name) || !f || typeof f.data !== 'string' || !f.data.startsWith('data:')) continue;
      await L.files.save(name, await dataUrlToBlob(f.data), f.type); n++;
    }
    await L.flush();
    return { ok: true, restored: n };
  };

  L.ready = (async () => { await L.init(); L.seedAcademic(store); })();
  L.ready.catch(() => { });
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof globalThis !== 'undefined' ? globalThis : window);
