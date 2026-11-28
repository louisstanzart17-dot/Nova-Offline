/* NOVA offline: jadwal, keuangan, notifikasi, akademik (padanan schedule.py, finance.py, notify.py, academic.py).
   Semua angka dihitung dari data tersimpan; tidak ada data karangan. Zona waktu tetap Asia/Jakarta (WIB, UTC+7). */
(function (G) {
  'use strict';
  const L = (G.NovaLocal = G.NovaLocal || {});
  const DAY = 86400000, WIB = 7 * 3600000;
  const DAYS_ID = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

  /* ---------- waktu ---------- */
  L.nowMs = () => Date.now(); // bisa diganti saat pengujian
  const p2 = n => String(n).padStart(2, '0');
  const jkt = (ms = L.nowMs()) => new Date(ms + WIB);                       // komponen UTC dari objek ini = jam dinding WIB
  const now = () => { const d = jkt(); return { date: d.toISOString().slice(0, 10), minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), weekday: (d.getUTCDay() + 6) % 7, hhmm: `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}` }; };
  const todayStr = () => now().date;
  const dms = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const addDays = (s, n) => new Date(dms(s) + n * DAY).toISOString().slice(0, 10);
  const diffDays = (a, b) => Math.round((dms(a) - dms(b)) / DAY);
  const weekdayOf = s => (new Date(dms(s)).getUTCDay() + 6) % 7;            // 0 = Senin
  const toMin = t => { if (!t) return null; const [h, m] = t.split(':'); return +h * 60 + +m; };
  const fromMin = m => { m = Math.max(0, Math.min(m, 24 * 60 - 1)); return `${p2(Math.floor(m / 60))}:${p2(m % 60)}`; };
  const atMs = (day, minutes) => dms(day) - WIB + minutes * 60000;           // day 00:00 WIB + menit
  const isoJ = ms => new Date(ms + WIB).toISOString().slice(0, 19) + '+07:00';
  const hhmmOf = ms => { const d = jkt(ms); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
  const monthOf = s => s.slice(0, 7);
  const sum = (arr, f) => arr.reduce((a, x) => a + f(x), 0);
  const idr = n => String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const bankers = x => { const f = Math.floor(x), r = x - f; if (r < 0.5) return f; if (r > 0.5) return f + 1; return f % 2 === 0 ? f : f + 1; };

  /* ---------- jadwal ---------- */
  function datesFor(ev, start, end) {
    const first = ev.date, out = [];
    const rec = ev.recurrence;
    const span = ev.end_date ? Math.max(0, diffDays(ev.end_date, first)) : 0;
    if (!rec) {
      for (let i = 0; i <= span; i++) { const day = addDays(first, i); if (day >= start && day <= end) out.push(day); }
      return out;
    }
    const last = rec.until && rec.until < end ? rec.until : end;
    const interval = Math.max(1, rec.interval || 1);
    const fw = weekdayOf(first);
    let day = first > start ? first : start;
    while (day <= last) {
      let ok = false;
      if (rec.freq === 'daily') ok = diffDays(day, first) % interval === 0;
      else if (rec.freq === 'weekly') {
        const weeks = Math.floor((diffDays(day, first) + fw) / 7);
        const days = (rec.days && rec.days.length) ? rec.days : [fw];
        ok = days.includes(weekdayOf(day)) && weeks % interval === 0 && day >= first;
      } else if (rec.freq === 'monthly') {
        const [fy, fm, fd] = first.split('-').map(Number), [y, m, d] = day.split('-').map(Number);
        const months = (y - fy) * 12 + m - fm;
        ok = d === fd && months % interval === 0 && months >= 0;
      }
      if (ok) out.push(day);
      day = addDays(day, 1);
    }
    return out;
  }
  function expandEvents(events, start, end, category) {
    const occ = [];
    for (const ev of events) {
      if (category && ev.category !== category) continue;
      for (const day of datesFor(ev, start, end)) {
        if ((ev.exceptions || []).includes(day)) continue;
        occ.push({ ...ev, event_id: ev.id, occ_date: day, recurring: !!ev.recurrence });
      }
    }
    occ.sort((a, b) => (a.occ_date < b.occ_date ? -1 : a.occ_date > b.occ_date ? 1 : ((a.start || '00:00') < (b.start || '00:00') ? -1 : (a.start || '00:00') > (b.start || '00:00') ? 1 : 0)));
    return occ;
  }
  function findConflicts(store, day, start, minutes, end, excludeId) {
    const s = toMin(start); if (s === null) return [];
    let e = end ? toMin(end) : s + minutes; if (e <= s) e = s + minutes;
    const found = [];
    for (const o of expandEvents(store.list('events'), day, day)) {
      const os = toMin(o.start); let oe = toMin(o.end);
      if (os === null || o.event_id === excludeId) continue;
      oe = oe && oe > os ? oe : os + 60;
      if (s < oe && os < e) found.push({ type: 'event', id: o.event_id, title: o.title, start: o.start, end: fromMin(oe) });
    }
    for (const t of store.list('tasks')) {
      if (t.date !== day || t.done || t.id === excludeId || !t.time) continue;
      const ts = toMin(t.time), te = ts + (parseInt(t.minutes) || 60);
      if (s < te && ts < e) found.push({ type: 'task', id: t.id, title: t.title, start: t.time, end: fromMin(te) });
    }
    return found;
  }
  function calendarMap(store, start, end) {
    const days = {};
    const slot = d => (days[d] = days[d] || { events: [], tasks: [], goals: [], deadlines: [], exams: [], journal: false });
    for (const o of expandEvents(store.list('events'), start, end)) slot(o.occ_date).events.push(o);
    for (const ex of store.list('examinations')) if (ex.date >= start && ex.date <= end) slot(ex.date).exams.push(ex.subject);
    for (const t of store.list('tasks')) {
      if (t.date && t.date >= start && t.date <= end) slot(t.date).tasks.push(t);
      if (t.deadline && t.deadline >= start && t.deadline <= end) slot(t.deadline).deadlines.push({ id: t.id, title: t.title, done: !!t.done });
    }
    for (const g of store.list('goals')) if (g.date >= start && g.date <= end) slot(g.date).goals.push(g);
    for (const j of store.list('journal_entries')) if (j.date >= start && j.date <= end) slot(j.date).journal = true;
    return days;
  }

  /* ---------- keuangan ---------- */
  const DISCRETIONARY = new Set(['Shopping', 'Entertainment', 'Personal care', 'Other']);
  function prevMonths(month, n) {
    let y = +month.slice(0, 4); const m = +month.slice(5); const out = [];
    for (let i = n - 1; i >= 0; i--) { let mm = m - i, yy = y; while (mm < 1) { mm += 12; yy -= 1; } out.push(`${yy}-${p2(mm)}`); }
    return out;
  }
  function fsummary(store, month) {
    month = month || todayStr().slice(0, 7);
    const incAll = store.list('income_transactions'), expAll = store.list('expense_transactions');
    const inc = incAll.filter(x => monthOf(x.date) === month), exp = expAll.filter(x => monthOf(x.date) === month);
    const budget = store.list('budgets').find(b => b.month === month) || null;
    const savedTotal = sum(store.list('savings_goals'), s => s.current);
    const incomeTotal = sum(inc, x => x.amount), expenseTotal = sum(exp, x => x.amount);
    const byCat = {}, daily = {};
    for (const x of exp) { byCat[x.category] = (byCat[x.category] || 0) + x.amount; daily[x.date] = (daily[x.date] || 0) + x.amount; }
    const available = sum(incAll, x => x.amount) - sum(expAll, x => x.amount) - savedTotal;
    const spendingBudget = budget ? budget.spending_budget : 0, flexibleBudget = budget ? budget.flexible_budget : 0;
    const flexibleSpent = Object.entries(byCat).filter(([k]) => DISCRETIONARY.has(k)).reduce((a, [, v]) => a + v, 0);
    const history = prevMonths(month, 6).map(m => ({ month: m, income: sum(incAll.filter(x => monthOf(x.date) === m), x => x.amount), expense: sum(expAll.filter(x => monthOf(x.date) === m), x => x.amount) }));
    const sortedDaily = {}; Object.keys(daily).sort().forEach(k => { sortedDaily[k] = daily[k]; });
    return {
      month, income: incomeTotal, expense: expenseTotal, month_balance: incomeTotal - expenseTotal, available_balance: available, savings_total: savedTotal,
      budget, spending_budget: spendingBudget, remaining_budget: budget ? spendingBudget - expenseTotal : null, flexible_budget: flexibleBudget,
      flexible_spent: flexibleSpent, flexible_remaining: budget ? flexibleBudget - flexibleSpent : null, by_category: byCat, daily_expense: sortedDaily,
      history, transaction_count: inc.length + exp.length,
    };
  }
  function monthlySavingsNeed(store, today) {
    today = today || todayStr(); let need = 0;
    for (const s of store.list('savings_goals')) {
      const remaining = s.target - s.current;
      if (remaining <= 0 || !s.target_date) continue;
      const days = Math.max(1, diffDays(s.target_date, today)), months = Math.max(1, bankers(days / 30));
      need += Math.ceil(remaining / months);
    }
    return need;
  }
  function evaluatePurchase(store, name, price, priority = 'normal') {
    const s = fsummary(store), available = s.available_balance, need = monthlySavingsNeed(store), reasons = [];
    let verdict = 'within_budget';
    if (s.transaction_count === 0 && !s.budget) {
      return { verdict: 'unknown', name, price, message: 'Belum ada data keuangan bulan ini, jadi aku belum bisa menilai dengan jujur. Catat dulu pemasukan dan pengeluaranmu ya.', reasons: [], numbers: { available_balance: available }, note: 'Keputusan akhir tetap di tanganmu.' };
    }
    if (price > available) { verdict = 'save_more'; reasons.push(`Harganya Rp${idr(price)} melebihi saldo tersedia Rp${idr(available)}.`); }
    else {
      const after = available - price;
      if (need && after < need) { verdict = 'wait'; reasons.push(`Setelah membeli, sisa saldo Rp${idr(after)} kurang dari kebutuhan tabungan bulan ini Rp${idr(need)}.`); }
      if (s.flexible_remaining !== null && price > Math.max(0, s.flexible_remaining)) { if (verdict === 'within_budget') verdict = 'wait'; reasons.push(`Sisa budget fleksibel bulan ini Rp${idr(Math.max(0, s.flexible_remaining))}, belum cukup untuk Rp${idr(price)}.`); }
      if (s.spending_budget && s.remaining_budget !== null && price > Math.max(0, s.remaining_budget)) { if (verdict === 'within_budget') verdict = 'wait'; reasons.push(`Sisa budget bulanan Rp${idr(Math.max(0, s.remaining_budget))} tidak cukup menampung ini.`); }
      if (price > 0.5 * available && verdict === 'within_budget') { verdict = 'wait'; reasons.push('Harganya lebih dari separuh saldo tersedia. Menunggu sebentar bisa membuat keuanganmu lebih longgar.'); }
    }
    if (verdict === 'within_budget') reasons.push('Masih masuk dalam saldo, budget fleksibel, dan target tabunganmu bulan ini.');
    const label = { within_budget: 'Masih masuk budget', wait: 'Lebih baik tunggu dulu', save_more: 'Tabung lebih banyak dulu', unknown: '' }[verdict];
    return {
      verdict, label, name, price, priority, reasons,
      numbers: { available_balance: available, monthly_savings_need: need, flexible_remaining: s.flexible_remaining, budget_remaining: s.remaining_budget },
      note: 'Ini hanya saran berdasarkan catatanmu. Keputusan akhir selalu ada di tanganmu, dan tidak perlu terburu-buru.',
    };
  }
  function suggestRewardBudget(store) {
    const s = fsummary(store), cap = Math.max(0, Math.trunc(s.available_balance * 0.10)), flex = s.flexible_remaining;
    if (flex === null) return Math.floor(cap / 5000) * 5000;
    return Math.floor(Math.min(cap, Math.max(0, flex)) / 5000) * 5000;
  }

  /* ---------- notifikasi (dijadwalkan lokal oleh Capacitor) ---------- */
  const NDEFAULTS = { enabled: true, school: true, tutoring: true, exam: true, deadline: true, goals: true, study: true, custom: true, school_lead: 30, tutoring_lead: 45, exam_lead: 60, deadline_lead: 720, goals_time: '07:00', vibrate: true, sound: true };
  const CHANNELS = { 'nova-school': ['Sekolah', 4], 'nova-tutoring': ['Bimbel', 4], 'nova-exam': ['Ujian', 5], 'nova-deadline': ['Tenggat', 4], 'nova-goals': ['Target harian', 3], 'nova-study': ['Belajar', 3], 'nova-custom': ['Pengingat', 4] };
  let crcTable = null;
  const crc32 = str => {
    if (!crcTable) { crcTable = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crcTable[n] = c >>> 0; } }
    const bytes = new TextEncoder().encode(str); let c = 0xFFFFFFFF;
    for (const b of bytes) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  };
  const nid = (...parts) => crc32(parts.join('|')) & 0x7FFFFFFF;
  const getNotifSettings = store => ({ ...NDEFAULTS, ...(store.get('notification_settings', 'me') || {}) });
  function buildPlan(store, days = 14, currentMs) {
    const cfg = getNotifSettings(store), cur = currentMs == null ? L.nowMs() : currentMs;
    const start = jkt(cur).toISOString().slice(0, 10), end = addDays(start, days), out = new Map();
    const push = (kind, channel, source, day, when, title, body) => {
      if (when <= cur) return;
      const i = nid(kind, source, day, hhmmOf(when));
      out.set(i, { id: i, kind, channel, title, body, at: isoJ(when), date: day });
    };
    if (!cfg.enabled) return { settings: cfg, channels: CHANNELS, notifications: [], count: 0 };
    for (const o of expandEvents(store.list('events'), start, end)) {
      const cat = o.category;
      if (!cfg[['school', 'tutoring', 'exam', 'deadline'].includes(cat) ? cat : 'custom']) continue;
      const ch = { school: 'nova-school', tutoring: 'nova-tutoring', exam: 'nova-exam', deadline: 'nova-deadline' }[cat] || 'nova-custom';
      const lead = { school: cfg.school_lead, tutoring: cfg.tutoring_lead, exam: cfg.exam_lead, deadline: cfg.deadline_lead }[cat] ?? 15;
      let when, body;
      if (o.start) { when = atMs(o.occ_date, toMin(o.start) - lead); body = `Mulai ${o.start}` + (o.location ? ` di ${o.location}` : '') + ` (${lead} menit lagi)`; }
      else { if (o.end_date && o.occ_date !== o.date) continue; when = atMs(o.occ_date, 7 * 60); body = 'Hari ini.'; }
      push(cat, ch, o.event_id, o.occ_date, when, o.title, body);
    }
    for (const ex of store.list('examinations')) {
      if (!cfg.exam || !(ex.date >= start && ex.date <= end)) continue;
      let when, body;
      if (ex.start) { when = atMs(ex.date, toMin(ex.start) - cfg.exam_lead); body = `Ujian jam ${ex.start}` + (ex.room ? `, ruang ${ex.room}` : '') + (ex.verified ? '' : ' (jadwal belum terverifikasi)'); }
      else { when = atMs(ex.date, 7 * 60); body = 'Ujian hari ini.'; }
      push('exam', 'nova-exam', ex.id, ex.date, when, `Ujian ${ex.subject}`, body);
      push('exam', 'nova-exam', ex.id + '-eve', addDays(ex.date, -1), atMs(addDays(ex.date, -1), 19 * 60), `Besok ujian ${ex.subject}`, 'Siapkan alat tulis dan istirahat cukup.');
    }
    for (const t of store.list('tasks')) {
      if (t.done) continue;
      if (t.deadline && cfg.deadline && t.deadline >= start && t.deadline <= end) {
        push('deadline', 'nova-deadline', t.id, t.deadline, atMs(t.deadline, 8 * 60), `Tenggat: ${t.title}`, 'Tenggatnya hari ini.');
        push('deadline', 'nova-deadline', t.id + '-eve', addDays(t.deadline, -1), atMs(addDays(t.deadline, -1), 19 * 60), `Besok tenggat: ${t.title}`, 'Masih sempat dicicil malam ini.');
      }
      if (t.date && t.time && t.date >= start && t.date <= end) {
        const study = t.kind === 'study';
        if (cfg[study ? 'study' : 'custom']) push(study ? 'study' : 'custom', study ? 'nova-study' : 'nova-custom', t.id, t.date, atMs(t.date, toMin(t.time) - 10), t.title, `Mulai ${t.time} (10 menit lagi)`);
      }
    }
    if (cfg.goals) {
      const [gh, gm] = cfg.goals_time.split(':');
      for (let i = 0; i <= days; i++) {
        const day = addDays(start, i), goals = store.list('goals').filter(g => g.date === day && !g.done);
        if (goals.length) push('goals', 'nova-goals', 'daily', day, atMs(day, +gh * 60 + +gm), `${goals.length} target hari ini`, goals.slice(0, 3).map(g => g.title).join(', '));
      }
    }
    const items = [...out.values()].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).slice(0, 60);
    return { settings: cfg, channels: CHANNELS, notifications: items, count: items.length, note: 'Notifikasi dijadwalkan lokal di perangkat. Mode Jangan Ganggu milik Android tetap dihormati.' };
  }

  /* ---------- akademik XII-4 SB ---------- */
  const EXAM_START = '2026-11-30', EXAM_END = '2026-12-12', SEED_FLAG = 'academic_seeded';
  const TUTORING = [{ days: [0, 2], start: '17:15', end: '18:45' }, { days: [4], start: '16:00', end: '19:15' }];
  function seedAcademic(store) {
    const me = store.get('users', 'me') || store.set('users', 'me', { name: 'Vanessa', school: 'SMA Dr. Wahidin Sudirohusodo Medan', group: 'XII-4 SB' });
    if (me[SEED_FLAG]) return { seeded: false };
    for (const t of TUTORING) {
      store.add('events', { title: 'Bimbel', date: t.days.includes(0) ? '2026-11-30' : '2026-11-27', end_date: null, start: t.start, end: t.end, category: 'tutoring', location: '', notes: 'Jadwal bimbel rutin dari pengguna.', recurrence: { freq: 'weekly', interval: 1, days: t.days, until: null }, exceptions: [] });
    }
    store.add('events', { title: 'Periode Ujian', date: EXAM_START, end_date: EXAM_END, start: null, end: null, category: 'exam', location: '', notes: 'Periode ujian 30 Nov - 12 Des 2026. Jadwal per mata pelajaran belum diisi: lengkapi di tab Akademik.', recurrence: null, exceptions: [] });
    store.update('users', 'me', { [SEED_FLAG]: true });
    return { seeded: true };
  }
  function academicOverview(store, today) {
    today = today || todayStr();
    const exams = store.list('examinations').sort((a, b) => { const x = a.date + '|' + (a.start || ''), y = b.date + '|' + (b.start || ''); return x < y ? -1 : x > y ? 1 : 0; });
    const subjects = store.list('subjects'), toStart = diffDays(EXAM_START, today), toEnd = diffDays(EXAM_END, today);
    let phase, label;
    if (toStart > 0) { phase = 'before'; label = `Ujian dimulai ${toStart} hari lagi`; } else if (toEnd >= 0) { phase = 'during'; label = 'Periode ujian sedang berlangsung'; } else { phase = 'after'; label = 'Periode ujian sudah selesai'; }
    const upcoming = exams.filter(e => e.date >= today), tasks = store.list('tasks').filter(t => ['assignment', 'study'].includes(t.kind)), sessions = store.list('study_sessions'), bySubject = {};
    for (const s of sessions) { const k = s.subject || 'Umum'; bySubject[k] = (bySubject[k] || 0) + s.minutes; }
    return {
      group: 'XII-4 SB', school: 'SMA Dr. Wahidin Sudirohusodo Medan',
      exam_period: { start: EXAM_START, end: EXAM_END, days_to_start: toStart, phase, label },
      exams, next_exam: upcoming[0] || null,
      roster_status: !exams.length ? 'kosong' : (exams.some(e => !e.verified) ? 'belum diverifikasi' : 'terverifikasi'),
      subjects, assignments: tasks.filter(t => t.kind === 'assignment'), revision: tasks.filter(t => t.kind === 'study' && !t.done),
      tutoring: expandEvents(store.list('events'), today, addDays(today, 14), 'tutoring'),
      study_minutes_total: sum(sessions, s => s.minutes), study_minutes_by_subject: bySubject, week_start: today,
    };
  }

  Object.assign(L, {
    DAYS_ID, now, todayStr, addDays, diffDays, weekdayOf, toMin, fromMin, idr, crc32, nid,
    expandEvents, findConflicts, calendarMap, financeSummary: fsummary, monthlySavingsNeed, evaluatePurchase, suggestRewardBudget,
    notifySettings: getNotifSettings, buildPlan, seedAcademic, academicOverview, NDEFAULTS, CHANNELS,
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof globalThis !== 'undefined' ? globalThis : window);
