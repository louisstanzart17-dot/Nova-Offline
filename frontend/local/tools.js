/* NOVA offline: fungsi (tools) yang dipanggil Gemini + klien Gemini + loop percakapan (padanan tools.py dan gemini.py).
   Aturan: hasil selalu {ok:true/false,...}; hapus & rencana belajar butuh confirmed; bentrok jadwal tidak menulis apa pun. */
(function (G) {
  'use strict';
  const L = (G.NovaLocal = G.NovaLocal || {});
  const { DAYS_ID, todayStr, addDays, diffDays, weekdayOf, toMin, fromMin, expandEvents, findConflicts, calendarMap } = L;
  const err = (msg, extra) => ({ ok: false, error: msg, ...(extra || {}) });

  /* ---------- difflib.get_close_matches (kecocokan judul yang mirip) ---------- */
  function longest(a, b, alo, ahi, blo, bhi) {
    let bi = alo, bj = blo, bk = 0, prev = new Map();
    for (let i = alo; i < ahi; i++) {
      const cur = new Map();
      for (let j = blo; j < bhi; j++) {
        if (a[i] !== b[j]) continue;
        const k = (prev.get(j - 1) || 0) + 1; cur.set(j, k);
        if (k > bk) { bi = i - k + 1; bj = j - k + 1; bk = k; }
      }
      prev = cur;
    }
    return [bi, bj, bk];
  }
  function matched(a, b, alo, ahi, blo, bhi) {
    const [i, j, k] = longest(a, b, alo, ahi, blo, bhi); if (!k) return 0;
    return k + (alo < i && blo < j ? matched(a, b, alo, i, blo, j) : 0) + (i + k < ahi && j + k < bhi ? matched(a, b, i + k, ahi, j + k, bhi) : 0);
  }
  const ratio = (a, b) => (a.length + b.length === 0 ? 1 : (2 * matched(a, b, 0, a.length, 0, b.length)) / (a.length + b.length));
  const closeMatches = (word, pool, n = 3, cutoff = 0.5) => pool.map(x => [ratio(word, x), x]).filter(([r]) => r >= cutoff).sort((p, q) => q[0] - p[0]).slice(0, n).map(p => p[1]);

  const validate = (name, data) => { const r = L.schema.validate(name, data); return r.error ? [null, err('Data tidak valid: ' + r.error)] : [r.value, null]; };

  function textBox(text, left = 60, top = 80, size = 34, color = '#49434C') {
    return { type: 'textbox', version: '5.3.0', left, top, width: 880, text, fontSize: size, fontFamily: 'Mali', fill: color, lineHeight: 1.3 };
  }

  class ToolBox {
    constructor(store) { this.s = store; }

    _find(col, id, query, onlyOpen = false, key = 'title') {
      if (id) { const doc = this.s.get(col, id); return doc ? [doc, null] : [null, err('Data tidak ditemukan.', { id })]; }
      if (!query) return [null, err('Sebutkan id atau kata kunci judulnya.')];
      const q = query.toLowerCase().trim();
      const items = this.s.list(col).filter(x => !(onlyOpen && x.done));
      let hits = items.filter(x => (x[key] || '').toLowerCase().includes(q) || (x.subject || '').toLowerCase().includes(q));
      if (!hits.length) { const close = closeMatches(q, items.map(x => (x[key] || '').toLowerCase())); hits = items.filter(x => close.includes((x[key] || '').toLowerCase())); }
      if (!hits.length) return [null, err(`Tidak ada yang cocok dengan '${query}'.`)];
      if (hits.length > 1) return [null, err('Ada lebih dari satu yang cocok. Tanyakan mana yang dimaksud.', { candidates: hits.slice(0, 6).map(h => ({ id: h.id, title: h[key], date: h.date })) })];
      return [hits[0], null];
    }

    /* ----- tugas ----- */
    create_task({ title, date = null, time = null, minutes = 60, deadline = null, priority = 'normal', subject = '', kind = 'task', notes = '', allow_conflict = false }) {
      const [data, e] = validate('tasks', { title, date, time, minutes, deadline, priority, subject, kind, notes }); if (e) return e;
      if (data.date && data.time && !allow_conflict) {
        const conflicts = findConflicts(this.s, data.date, data.time, data.minutes);
        if (conflicts.length) return err('Jadwal bentrok. Tanyakan pada pengguna apakah tetap ingin dimasukkan.', { conflicts, saved: false });
      }
      return { ok: true, task: this.s.add('tasks', data) };
    }
    update_task({ task_id, title_query, title, date, time, minutes, deadline, priority, done, subject, notes, allow_conflict = false }) {
      const [doc, e] = this._find('tasks', task_id, title_query, !task_id); if (e) return e;
      const patch = {}; Object.entries({ title, date, time, minutes, deadline, priority, done, subject, notes }).forEach(([k, v]) => { if (v !== undefined && v !== null) patch[k] = v; });
      const [merged, e2] = validate('tasks', { ...doc, ...patch }); if (e2) return e2;
      if (('date' in patch || 'time' in patch) && merged.date && merged.time && !allow_conflict) {
        const conflicts = findConflicts(this.s, merged.date, merged.time, merged.minutes, null, doc.id);
        if (conflicts.length) return err('Jadwal bentrok. Tanyakan pada pengguna apakah tetap ingin memindahkannya.', { conflicts, saved: false });
      }
      return { ok: true, task: this.s.update('tasks', doc.id, merged) };
    }
    delete_task({ task_id, title_query, confirmed = false }) {
      const [doc, e] = this._find('tasks', task_id, title_query); if (e) return e;
      if (!confirmed) return { ok: false, needs_confirmation: true, saved: false, message: `Tugas '${doc.title}' akan dihapus. Minta konfirmasi pengguna, lalu panggil lagi dengan confirmed=true.`, task: { id: doc.id, title: doc.title, date: doc.date ?? null } };
      this.s.delete('tasks', doc.id);
      return { ok: true, deleted: { id: doc.id, title: doc.title } };
    }
    list_tasks({ date, status = 'open', query } = {}) {
      let items = this.s.list('tasks');
      if (date) items = items.filter(t => t.date === date);
      if (status === 'open') items = items.filter(t => !t.done); else if (status === 'done') items = items.filter(t => t.done);
      if (query) { const q = query.toLowerCase(); items = items.filter(t => t.title.toLowerCase().includes(q) || (t.subject || '').toLowerCase().includes(q)); }
      return { ok: true, count: items.length, tasks: items.slice(0, 40) };
    }

    /* ----- kegiatan & jadwal ----- */
    create_event({ title, date, start = null, end = null, category = 'personal', location = '', notes = '', end_date = null, recurrence_freq, recurrence_days, recurrence_until = null, allow_conflict = false }) {
      const rec = recurrence_freq ? { freq: recurrence_freq, days: recurrence_days || [], until: recurrence_until } : null;
      const [data, e] = validate('events', { title, date, end_date, start, end, category, location, notes, recurrence: rec }); if (e) return e;
      if (start && !allow_conflict) {
        const minutes = end && toMin(end) > toMin(start) ? toMin(end) - toMin(start) : 60;
        const conflicts = findConflicts(this.s, date, start, minutes, end);
        if (conflicts.length) return err('Jadwal bentrok. Tanyakan pada pengguna apakah tetap ingin dimasukkan.', { conflicts, saved: false });
      }
      return { ok: true, event: this.s.add('events', data) };
    }
    get_calendar_events({ date_from, date_to, category }) {
      date_to = date_to || date_from;
      const occ = expandEvents(this.s.list('events'), date_from, date_to, category);
      return { ok: true, count: occ.length, events: occ.map(o => ({ event_id: o.event_id, date: o.occ_date, title: o.title, start: o.start ?? null, end: o.end ?? null, category: o.category, location: o.location, recurring: o.recurring })) };
    }
    get_schedule({ date_from, date_to }) {
      date_to = date_to || date_from;
      if (diffDays(date_to, date_from) > 31) return err('Rentang terlalu panjang (maksimal 31 hari).');
      const cmap = calendarMap(this.s, date_from, date_to), out = [];
      for (const day of Object.keys(cmap).sort()) {
        const c = cmap[day];
        out.push({
          date: day, weekday: DAYS_ID[weekdayOf(day)],
          events: c.events.map(e => ({ title: e.title, start: e.start ?? null, end: e.end ?? null, category: e.category })),
          tasks: c.tasks.map(t => ({ id: t.id, title: t.title, time: t.time ?? null, done: t.done, priority: t.priority })),
          goals: c.goals.map(g => ({ id: g.id, title: g.title, done: g.done, priority: g.priority })),
          deadlines: c.deadlines, exams: c.exams, journal_written: c.journal,
        });
      }
      return { ok: true, from: date_from, to: date_to, days: out, empty: !out.length };
    }

    /* ----- keuangan ----- */
    add_income({ amount, category = 'Other', date, description = '' }) {
      const [data, e] = validate('income_transactions', { amount, category, date: date || todayStr(), description }); return e || { ok: true, income: this.s.add('income_transactions', data) };
    }
    add_expense({ amount, category = 'Other', date, description = '' }) {
      const [data, e] = validate('expense_transactions', { amount, category, date: date || todayStr(), description }); return e || { ok: true, expense: this.s.add('expense_transactions', data) };
    }
    get_financial_summary({ month } = {}) { return { ok: true, ...L.financeSummary(this.s, month) }; }
    create_budget({ month, spending_budget, savings_allocation = 0, flexible_budget }) {
      const flex = flexible_budget !== undefined && flexible_budget !== null ? flexible_budget : Math.floor(Math.max(0, spending_budget - savings_allocation) / 4);
      const [data, e] = validate('budgets', { month, spending_budget, savings_allocation, flexible_budget: flex }); if (e) return e;
      const existing = this.s.list('budgets').find(b => b.month === month);
      const doc = existing ? this.s.update('budgets', existing.id, data) : this.s.add('budgets', data);
      return { ok: true, budget: doc, updated_existing: !!existing };
    }
    evaluate_reward({ wishlist_id, name, price, priority = 'normal' } = {}) {
      if (wishlist_id) { const w = this.s.get('wishlists', wishlist_id); if (!w) return err('Item wishlist tidak ditemukan.'); name = w.name; price = w.price; priority = w.priority; }
      if (!name || !price) return err('Butuh nama dan harga barang.');
      const res = L.evaluatePurchase(this.s, name, parseInt(price), priority);
      if (wishlist_id) this.s.update('wishlists', wishlist_id, { last_evaluation: { ...res, date: todayStr() } });
      res.suggested_reward_budget = L.suggestRewardBudget(this.s);
      return { ok: true, ...res };
    }

    /* ----- jurnal ----- */
    create_journal_entry({ date, title = '', text = '', mood = '' } = {}) {
      date = date || todayStr();
      if (this.s.list('journal_entries').some(j => j.date === date)) return err('Jurnal tanggal itu sudah ada. Gunakan update_journal_entry untuk menambah isi.', { date });
      const [data, e] = validate('journal_entries', { date, title, mood }); if (e) return e;
      const entry = this.s.add('journal_entries', data);
      const canvas = { version: '5.3.0', objects: text ? [textBox(text)] : [], background: '' };
      const [pg] = validate('journal_pages', { entry_id: entry.id, index: 0, canvas });
      const page = this.s.add('journal_pages', pg);
      return { ok: true, entry, page_id: page.id };
    }
    update_journal_entry({ entry_id, date, title, mood, append_text } = {}) {
      const entry = entry_id ? this.s.get('journal_entries', entry_id) : this.s.list('journal_entries').find(j => j.date === (date || todayStr()));
      if (!entry) return err('Jurnal tidak ditemukan. Buat dulu dengan create_journal_entry.');
      const patch = {}; if (title !== undefined && title !== null) patch.title = title; if (mood !== undefined && mood !== null) patch.mood = mood;
      if (Object.keys(patch).length) this.s.update('journal_entries', entry.id, patch);
      if (append_text) {
        const pages = this.s.list('journal_pages', { entry_id: entry.id }).sort((a, b) => a.index - b.index);
        const page = pages.length ? pages[pages.length - 1] : this.s.add('journal_pages', validate('journal_pages', { entry_id: entry.id })[0]);
        const canvas = page.canvas && Object.keys(page.canvas).length ? page.canvas : { version: '5.3.0', objects: [] };
        canvas.objects = canvas.objects || [];
        /* taruh teks baru di bawah teks terakhir (perkiraan tinggi dari jumlah baris), bukan menumpuk di atas */
        const bottoms = canvas.objects.filter(o => ['textbox', 'i-text'].includes(o.type)).map(o => (o.top || 0) + (o.height ? o.height * (o.scaleY || 1) : ((o.fontSize || 34) * (o.lineHeight || 1.3) * Math.max(1, String(o.text || '').split('\n').length) + 20)));
        const top = bottoms.length ? Math.max(...bottoms) + 20 : 80;
        canvas.objects.push(textBox(append_text, 60, Math.min(Math.round(top), 1250)));
        this.s.update('journal_pages', page.id, { canvas });
      }
      return { ok: true, entry: this.s.get('journal_entries', entry.id) };
    }

    /* ----- target harian ----- */
    create_goal({ title, date, priority = 'normal', deadline_time = null, notes = '' }) {
      const [data, e] = validate('goals', { title, date: date || todayStr(), priority, deadline_time, notes }); return e || { ok: true, goal: this.s.add('goals', data) };
    }
    complete_goal({ goal_id, title_query, done = true } = {}) {
      const [doc, e] = this._find('goals', goal_id, title_query, done && !goal_id); if (e) return e;
      return { ok: true, goal: this.s.update('goals', doc.id, { done, progress: done ? 100 : (doc.progress || 0) }) };
    }

    /* ----- rencana belajar ----- */
    create_study_plan({ subject, total_minutes, date_from, date_to, preferred_start = '16:00', confirmed = false, max_daily_minutes = 180 }) {
      const startDay = date_from || addDays(todayStr(), 1), endDay = date_to || addDays(startDay, 6);
      if (diffDays(endDay, startDay) > 30) return err('Rentang rencana maksimal 30 hari.');
      if (!(total_minutes >= 15 && total_minutes <= 3000)) return err('Total waktu belajar harus antara 15 menit dan 50 jam.');
      let remaining = total_minutes, day = startDay; const plan = [];
      while (remaining > 0 && day <= endDay) {
        let used = this.s.list('tasks').filter(t => t.date === day && t.kind === 'study' && !t.done).reduce((a, t) => a + (parseInt(t.minutes) || 60), 0);
        let cursor = toMin(preferred_start) || 16 * 60;
        while (remaining > 0 && used < max_daily_minutes && cursor < 21 * 60) {
          const block = Math.min(90, remaining, max_daily_minutes - used);
          if (block < 15) break;
          const conflicts = findConflicts(this.s, day, fromMin(cursor), block);
          if (conflicts.length) { cursor = Math.max(...conflicts.map(c => toMin(c.end))) + 10; continue; }
          if (cursor + block > 21 * 60 + 30) break;
          plan.push({ date: day, time: fromMin(cursor), minutes: block, title: `Belajar ${subject}`, subject });
          remaining -= block; used += block; cursor += block + 15;
        }
        day = addDays(day, 1);
      }
      const info = { total_planned: total_minutes - remaining, unplaced_minutes: remaining, sessions: plan };
      if (!plan.length) return err('Tidak ada slot kosong dalam rentang itu. Coba perluas tanggalnya.');
      if (!confirmed) return { ok: false, needs_confirmation: true, saved: false, message: 'Ini baru usulan, belum disimpan. Tampilkan ke pengguna, lalu panggil lagi dengan confirmed=true bila setuju.', ...info };
      const created = [];
      for (const p of plan) { const [data, e] = validate('tasks', { ...p, kind: 'study' }); if (e) return e; created.push(this.s.add('tasks', data).id); }
      return { ok: true, created_task_ids: created, ...info };
    }

    /* ----- ringkasan harian ----- */
    get_daily_recap({ date } = {}) {
      const day = date || todayStr(), s = this.s;
      const tasks = s.list('tasks').filter(t => t.date === day), goals = s.list('goals').filter(g => g.date === day);
      const exp = s.list('expense_transactions').filter(x => x.date === day), inc = s.list('income_transactions').filter(x => x.date === day);
      const journal = s.list('journal_entries').find(j => j.date === day);
      const nxt = this.get_schedule({ date_from: addDays(day, 1), date_to: addDays(day, 3) }).days;
      const study = s.list('study_sessions').filter(x => x.date === day).reduce((a, x) => a + x.minutes, 0);
      return {
        ok: true, date: day, tasks_done: tasks.filter(t => t.done).map(t => t.title), tasks_open: tasks.filter(t => !t.done).map(t => t.title),
        goals_done: goals.filter(g => g.done).map(g => g.title), goals_open: goals.filter(g => !g.done).map(g => g.title),
        expense_total: exp.reduce((a, x) => a + x.amount, 0), income_total: inc.reduce((a, x) => a + x.amount, 0),
        expense_items: exp.map(x => ({ amount: x.amount, category: x.category, description: x.description })),
        journal_written: !!journal, study_minutes: study, next_3_days: nxt,
      };
    }

    call(name, args) {
      if (!TOOL_NAMES.has(name) || typeof this[name] !== 'function') return err(`Fungsi tidak dikenal: ${name}`);
      try {
        const clean = {}; Object.entries(args || {}).forEach(([k, v]) => { if (v !== null && v !== undefined) clean[k] = v; });
        const decl = TOOL_DECLARATIONS.find(t => t.name === name), allowed = Object.keys(decl.parameters.properties), needed = decl.parameters.required || [];
        const unknown = Object.keys(clean).filter(k => !allowed.includes(k)), missing = needed.filter(k => !(k in clean));
        if (unknown.length) return err(`Parameter tidak sesuai: ${name}() got an unexpected keyword argument '${unknown[0]}'`);
        if (missing.length) return err(`Parameter tidak sesuai: ${name}() missing required argument: '${missing[0]}'`);
        return this[name](clean);
      } catch (e) { return err(`Gagal menjalankan ${name}: ${e && e.message ? e.message : e}`); }
    }
  }

  const _S = 'string', _I = 'integer', _B = 'boolean';
  const DATE = { type: _S, description: 'Tanggal format YYYY-MM-DD (zona WIB)' }, TIME = { type: _S, description: 'Jam 24 jam format HH:MM' }, PRIO = { type: _S, enum: ['high', 'normal', 'low'] };
  const fn = (name, description, properties, required) => ({ name, description, parameters: { type: 'object', properties, ...(required && required.length ? { required } : {}) } });
  const EC = L.schema.EVENT_CATEGORIES, XC = L.schema.EXPENSE_CATEGORIES, IC = L.schema.INCOME_CATEGORIES;
  const TOOL_DECLARATIONS = [
    fn('create_task', 'Buat tugas/to-do (opsional berjam). Dicek bentrok dulu. Untuk PR/tugas sekolah pakai kind=assignment.',
      { title: { type: _S }, date: DATE, time: TIME, minutes: { type: _I, description: 'Durasi menit, default 60' }, deadline: DATE, priority: PRIO, subject: { type: _S }, kind: { type: _S, enum: ['task', 'study', 'assignment'] }, notes: { type: _S }, allow_conflict: { type: _B, description: 'true hanya jika pengguna sudah setuju bentrok' } }, ['title']),
    fn('update_task', 'Ubah/pindahkan/selesaikan tugas. Pakai task_id atau title_query (kata kunci judul/mapel).',
      { task_id: { type: _S }, title_query: { type: _S }, title: { type: _S }, date: DATE, time: TIME, minutes: { type: _I }, deadline: DATE, priority: PRIO, done: { type: _B }, subject: { type: _S }, notes: { type: _S }, allow_conflict: { type: _B } }),
    fn('delete_task', 'Hapus tugas. WAJIB konfirmasi: panggil tanpa confirmed, tanya pengguna, lalu panggil lagi dengan confirmed=true.', { task_id: { type: _S }, title_query: { type: _S }, confirmed: { type: _B } }),
    fn('list_tasks', 'Daftar tugas, bisa difilter tanggal/status (open|done|all)/kata kunci.', { date: DATE, status: { type: _S, enum: ['open', 'done', 'all'] }, query: { type: _S } }),
    fn('create_event', 'Buat kegiatan kalender (sekolah, bimbel, ujian, pribadi, deadline), bisa berulang. recurrence_days: 0=Senin..6=Minggu.',
      { title: { type: _S }, date: DATE, end_date: DATE, start: TIME, end: TIME, category: { type: _S, enum: EC }, location: { type: _S }, notes: { type: _S }, recurrence_freq: { type: _S, enum: ['daily', 'weekly', 'monthly'] }, recurrence_days: { type: 'array', items: { type: _I } }, recurrence_until: DATE, allow_conflict: { type: _B } }, ['title', 'date']),
    fn('get_schedule', 'Ambil jadwal lengkap (kegiatan, tugas, target, deadline, ujian) untuk satu tanggal atau rentang (maks 31 hari).', { date_from: DATE, date_to: DATE }, ['date_from']),
    fn('get_calendar_events', 'Ambil kegiatan kalender saja (termasuk yang berulang) dalam rentang tanggal.', { date_from: DATE, date_to: DATE, category: { type: _S, enum: EC } }, ['date_from']),
    fn('add_income', 'Catat pemasukan dalam Rupiah (bilangan bulat). 25 ribu = 25000.', { amount: { type: _I }, category: { type: _S, enum: IC }, date: DATE, description: { type: _S } }, ['amount']),
    fn('add_expense', 'Catat pengeluaran dalam Rupiah (bilangan bulat). Makan/jajan = Food, ojek/bensin = Transportation, buku/les = Education.', { amount: { type: _I }, category: { type: _S, enum: XC }, date: DATE, description: { type: _S } }, ['amount']),
    fn('get_financial_summary', 'Ringkasan keuangan sebulan dari transaksi tersimpan: pemasukan, pengeluaran, saldo, sisa budget, tabungan, per kategori.', { month: { type: _S, description: 'YYYY-MM, default bulan ini' } }),
    fn('create_budget', 'Buat atau perbarui budget bulanan.', { month: { type: _S }, spending_budget: { type: _I }, savings_allocation: { type: _I }, flexible_budget: { type: _I } }, ['month', 'spending_budget']),
    fn('create_journal_entry', 'Buat jurnal harian baru (satu per tanggal) dengan teks awal yang bisa diedit di kanvas scrapbook.', { date: DATE, title: { type: _S }, text: { type: _S }, mood: { type: _S } }),
    fn('update_journal_entry', 'Ubah judul/mood jurnal atau tambahkan teks ke halaman terakhir jurnal.', { entry_id: { type: _S }, date: DATE, title: { type: _S }, mood: { type: _S }, append_text: { type: _S } }),
    fn('create_goal', 'Buat target harian (hari ini atau besok).', { title: { type: _S }, date: DATE, priority: PRIO, deadline_time: TIME, notes: { type: _S } }, ['title']),
    fn('complete_goal', 'Tandai target harian selesai (atau batalkan dengan done=false).', { goal_id: { type: _S }, title_query: { type: _S }, done: { type: _B } }),
    fn('create_study_plan', 'Susun rencana belajar realistis. WAJIB konfirmasi: panggil dulu tanpa confirmed untuk melihat usulan, tampilkan ke pengguna, lalu confirmed=true setelah setuju.',
      { subject: { type: _S }, total_minutes: { type: _I }, date_from: DATE, date_to: DATE, preferred_start: TIME, confirmed: { type: _B }, max_daily_minutes: { type: _I } }, ['subject', 'total_minutes']),
    fn('evaluate_reward', 'Nilai apakah sebuah pembelian/hadiah untuk diri sendiri sesuai kondisi keuangan nyata. Bisa dari wishlist_id atau name+price.', { wishlist_id: { type: _S }, name: { type: _S }, price: { type: _I }, priority: PRIO }),
    fn('get_daily_recap', 'Rekap satu hari: yang selesai, yang belum, pengeluaran, jurnal, belajar, dan 3 hari ke depan.', { date: DATE }),
  ];
  const TOOL_NAMES = new Set(TOOL_DECLARATIONS.map(t => t.name));

  function systemPrompt(store) {
    const n = L.now(), prof = store.get('users', 'me') || {};
    return `Kamu NOVI, teman belajar dan asisten pribadi yang imut, hangat, dan ringkas di aplikasi NOVA.
Pengguna: ${prof.name || 'Vanessa'}, siswa kelas ${prof.group || 'XII-4 SB'} di ${prof.school || 'SMA Dr. Wahidin Sudirohusodo Medan'}.
Sekarang: ${n.date} (${DAYS_ID[n.weekday]}), jam ${n.hhmm} WIB. Zona waktu Asia/Jakarta.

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
`;
  }

  /* ---------- Gemini (REST langsung dari HP). Kunci disimpan hanya di perangkat ini. ---------- */
  class GeminiError extends Error { }
  const FALLBACKS = ['gemini-3.5-flash', 'gemini-3.6-flash', 'gemini-2.5-flash'];
  const ls = { get: k => { try { return G.localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { v ? G.localStorage.setItem(k, v) : G.localStorage.removeItem(k); } catch { } } };
  const gemini = {
    getKey: () => ls.get('nova-gemini-key'), setKey: v => ls.set('nova-gemini-key', (v || '').trim()),
    getModel: () => ls.get('nova-gemini-model') || FALLBACKS[0], setModel: v => ls.set('nova-gemini-model', (v || '').trim()),
    get configured() { return !!ls.get('nova-gemini-key'); },
    async generate(contents, system, tools) {
      const key = gemini.getKey();
      if (!key) throw new GeminiError('Kunci Gemini belum diisi. Buka Pengaturan lalu isi kunci API Gemini.');
      const body = { systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature: 0.4, maxOutputTokens: 1024 } };
      if (tools && tools.length) { body.tools = [{ functionDeclarations: tools }]; body.toolConfig = { functionCallingConfig: { mode: 'AUTO' } }; }
      const tried = [];
      for (const model of [...new Set([gemini.getModel(), ...FALLBACKS])]) {
        const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 40000);
        let r;
        try { r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal: ctl.signal }); }
        catch (e) { throw new GeminiError('Tidak bisa menghubungi Gemini. Periksa koneksi internet HP-mu.'); }
        finally { clearTimeout(timer); }
        if (r.status === 404) { tried.push(model); continue; }
        if (!r.ok) { let msg = ''; try { msg = ((await r.json()).error || {}).message || ''; } catch { } throw new GeminiError(`Gemini membalas ${r.status}. ${msg.slice(0, 200)}`); }
        if (model !== gemini.getModel()) gemini.setModel(model);
        return r.json();
      }
      throw new GeminiError('Model Gemini tidak ditemukan: ' + tried.join(', ') + '. Isi nama model yang tersedia di Pengaturan (lihat ai.google.dev).');
    },
  };
  L.llm = gemini; L.setLLM = x => { L.llm = x || gemini; };

  const MAX_STEPS = 6, HISTORY_LIMIT = 20;
  const partsOf = resp => {
    const c = (resp && resp.candidates) || [];
    if (!c.length) { const reason = ((resp && resp.promptFeedback) || {}).blockReason; throw new GeminiError('Gemini tidak memberi jawaban' + (reason ? ` (${reason}).` : '.')); }
    return (c[0].content || {}).parts || [];
  };
  async function runChat(store, llm, userText, conversationId) {
    userText = (userText || '').trim();
    if (!userText) { const e = new Error('Pesan kosong.'); e.status = 422; throw e; }
    if (userText.length > 2000) { const e = new Error('Pesan terlalu panjang (maksimal 2000 karakter).'); e.status = 422; throw e; }
    const conv = (conversationId && store.get('conversations', conversationId)) || store.add('conversations', { title: userText.slice(0, 40) });
    const history = store.list('messages', { conversation_id: conv.id }).slice(-HISTORY_LIMIT);
    const contents = history.filter(m => m.text).map(m => ({ role: m.role, parts: [{ text: m.text }] }));
    contents.push({ role: 'user', parts: [{ text: userText }] });
    store.add('messages', { conversation_id: conv.id, role: 'user', text: userText });
    const tb = new ToolBox(store), system = systemPrompt(store), actions = [];
    let reply = '', finished = false;
    for (let step = 0; step < MAX_STEPS; step++) {
      const resp = await llm.generate(contents, system, TOOL_DECLARATIONS), parts = partsOf(resp);
      const calls = parts.filter(p => p.functionCall).map(p => p.functionCall);
      if (!calls.length) { reply = parts.map(p => p.text || '').join('').trim(); finished = true; break; }
      contents.push({ role: 'model', parts });  // parts utuh (termasuk thoughtSignature) dikembalikan apa adanya
      const responses = [];
      for (const c of calls) {
        const result = tb.call(c.name, c.args || {});
        actions.push({ name: c.name, args: c.args || {}, result });
        responses.push({ functionResponse: { name: c.name, response: { result } } });
      }
      contents.push({ role: 'user', parts: responses });
    }
    if (!finished) reply = 'Maaf, aku butuh terlalu banyak langkah untuk ini. Coba pecah jadi permintaan yang lebih kecil ya.';
    if (!reply) reply = 'Aku belum punya jawaban untuk itu. Bisa dijelaskan lagi?';
    store.add('messages', { conversation_id: conv.id, role: 'model', text: reply, actions: actions.map(a => ({ name: a.name, ok: !!a.result.ok })) });
    return { conversation_id: conv.id, reply, actions };
  }

  Object.assign(L, { ToolBox, TOOL_DECLARATIONS, TOOL_NAMES, systemPrompt, GeminiError, runChat, textBox, closeMatches, FALLBACKS });
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof globalThis !== 'undefined' ? globalThis : window);
