/* NOVA offline: validasi data per koleksi (padanan backend/schemas.py). */
(function (G) {
  'use strict';
  const L = (G.NovaLocal = G.NovaLocal || {});
  const RE = { date: /^\d{4}-\d{2}-\d{2}$/, month: /^\d{4}-\d{2}$/, time: /^([01]\d|2[0-3]):[0-5]\d$/ };
  const REQ = Symbol('req');

  /* pembuat field. def === REQ berarti wajib diisi. */
  const S = (def = '', o = {}) => ({ t: 'str', def, ...o });
  const I = (def, o = {}) => ({ t: 'int', def, ...o });
  const B = (def = false) => ({ t: 'bool', def });
  const DATE = def => S(def, { pat: RE.date, pm: 'format harus YYYY-MM-DD' });
  const MONTH = def => S(def, { pat: RE.month, pm: 'format harus YYYY-MM' });
  const TIME = def => S(def, { pat: RE.time, pm: 'format harus HH:MM (24 jam)' });
  const OPT = f => ({ ...f, opt: true, def: null });
  const LST = (item, def = []) => ({ t: 'list', item, def });
  const OBJ = (def = {}) => ({ t: 'obj', def });
  const NEST = spec => ({ t: 'nest', spec });
  const ENUM = (vals, def) => S(def, { en: vals });
  const PRIO = () => ENUM(['high', 'normal', 'low'], 'normal');

  const fail = (loc, msg) => ({ loc, msg });
  const copy = v => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

  function coerce(f, v, loc, errs) {
    switch (f.t) {
      case 'str': {
        if (typeof v !== 'string') { errs.push(fail(loc, 'harus berupa teks')); return undefined; }
        v = v.trim();
        if (f.min != null && v.length < f.min) { errs.push(fail(loc, `minimal ${f.min} karakter`)); return undefined; }
        if (f.max != null && v.length > f.max) { errs.push(fail(loc, `maksimal ${f.max} karakter`)); return undefined; }
        if (f.pat && !f.pat.test(v)) { errs.push(fail(loc, f.pm || 'format tidak sesuai')); return undefined; }
        if (f.en && !f.en.includes(v)) { errs.push(fail(loc, 'harus salah satu dari: ' + f.en.join(', '))); return undefined; }
        return v;
      }
      case 'int': {
        let n = v;
        if (typeof v === 'string' && /^\s*-?\d+\s*$/.test(v)) n = parseInt(v, 10);
        if (typeof n !== 'number' || !Number.isInteger(n)) { errs.push(fail(loc, 'harus berupa bilangan bulat')); return undefined; }
        if (f.gt != null && !(n > f.gt)) { errs.push(fail(loc, `harus lebih dari ${f.gt}`)); return undefined; }
        if (f.ge != null && n < f.ge) { errs.push(fail(loc, `minimal ${f.ge}`)); return undefined; }
        if (f.le != null && n > f.le) { errs.push(fail(loc, `maksimal ${f.le}`)); return undefined; }
        return n;
      }
      case 'bool': {
        if (typeof v === 'boolean') return v;
        if (typeof v === 'string') { const s = v.trim().toLowerCase(); if (['true', '1', 'yes', 'on', 'y', 't'].includes(s)) return true; if (['false', '0', 'no', 'off', 'n', 'f'].includes(s)) return false; }
        if (v === 1 || v === 0) return !!v;
        errs.push(fail(loc, 'harus benar/salah')); return undefined;
      }
      case 'obj':
        if (v && typeof v === 'object' && !Array.isArray(v)) return copy(v);
        errs.push(fail(loc, 'harus berupa objek')); return undefined;
      case 'list': {
        if (!Array.isArray(v)) { errs.push(fail(loc, 'harus berupa daftar')); return undefined; }
        return v.map((x, i) => coerce(f.item, x, `${loc}.${i}`, errs));
      }
      case 'nest': return model(f.spec, v, loc, errs);
    }
  }

  function model(spec, data, prefix, errs) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) { errs.push(fail(prefix || 'body', 'harus berupa objek')); return undefined; }
    const out = {};
    for (const [k, f] of Object.entries(spec)) {
      const loc = prefix ? `${prefix}.${k}` : k;
      const v = data[k];
      if (v === undefined || (v === null && f.opt)) {
        if (f.def === REQ) { errs.push(fail(loc, 'wajib diisi')); continue; }
        out[k] = copy(f.def); continue;
      }
      if (v === null) { errs.push(fail(loc, 'tidak boleh kosong')); continue; }
      out[k] = coerce(f, v, loc, errs);
    }
    return out;
  }

  const req = f => ({ ...f, def: REQ });
  const TX = { amount: req(I(undefined, { gt: 0, le: 10_000_000_000 })), date: req(DATE()), description: S('', { max: 200 }) };
  const MODELS = {
    tasks: {
      title: req(S('', { min: 1, max: 200 })), date: OPT(DATE()), time: OPT(TIME()), minutes: I(60, { ge: 5, le: 720 }), deadline: OPT(DATE()),
      priority: PRIO(), kind: ENUM(['task', 'study', 'assignment'], 'task'), subject: S(''), done: B(false), notes: S('', { max: 1000 }),
    },
    goals: {
      title: req(S('', { min: 1, max: 200 })), date: req(DATE()), priority: PRIO(), deadline_time: OPT(TIME()),
      progress: I(0, { ge: 0, le: 100 }), done: B(false), notes: S('', { max: 1000 }),
    },
    events: {
      title: req(S('', { min: 1, max: 200 })), date: req(DATE()), end_date: OPT(DATE()), start: OPT(TIME()), end: OPT(TIME()),
      category: ENUM(['school', 'tutoring', 'exam', 'personal', 'deadline'], 'personal'), location: S('', { max: 200 }), notes: S('', { max: 1000 }),
      recurrence: OPT(NEST({ freq: ENUM(['daily', 'weekly', 'monthly'], 'weekly'), interval: I(1, { ge: 1, le: 52 }), days: LST(I(0)), until: OPT(DATE()) })),
      exceptions: LST(DATE()),
    },
    journal_entries: { date: req(DATE()), title: S('', { max: 200 }), mood: S('', { max: 40 }), page_count: I(1, { ge: 1, le: 50 }) },
    journal_pages: { entry_id: req(S()), index: I(0, { ge: 0, le: 49 }), background: S('cream'), width: I(1000), height: I(1400), canvas: OBJ({}), thumbnail: S('') },
    income_transactions: { ...TX, category: ENUM(['Allowance', 'Salary', 'Gift', 'Prize', 'Other'], 'Other') },
    expense_transactions: { ...TX, category: ENUM(['Food', 'Transportation', 'Education', 'Shopping', 'Entertainment', 'Personal care', 'Other'], 'Other') },
    budgets: { month: req(MONTH()), spending_budget: I(0, { ge: 0 }), savings_allocation: I(0, { ge: 0 }), flexible_budget: I(0, { ge: 0 }) },
    savings_goals: { name: req(S('', { min: 1, max: 100 })), target: req(I(undefined, { gt: 0 })), current: I(0, { ge: 0 }), target_date: OPT(DATE()) },
    wishlists: {
      name: req(S('', { min: 1, max: 100 })), price: req(I(undefined, { gt: 0 })), category: S('Other'), priority: PRIO(), desired_date: OPT(DATE()),
      status: ENUM(['wishlist', 'bought', 'dropped'], 'wishlist'), last_evaluation: OPT(OBJ()),
    },
    reward_history: {
      kind: ENUM(['milestone', 'purchase'], 'milestone'), title: req(S('', { min: 1, max: 200 })), amount: I(0, { ge: 0 }), date: req(DATE()),
      achieved: B(false), wishlist_id: OPT(S()), note: S(''),
    },
    subjects: { name: req(S('', { min: 1, max: 80 })), group: S('XII SB'), progress: I(0, { ge: 0, le: 100 }), color: S('lav'), topics: LST(S()) },
    examinations: { subject: req(S('', { min: 1, max: 80 })), date: req(DATE()), start: OPT(TIME()), end: OPT(TIME()), room: S(''), verified: B(false), notes: S('') },
    study_sessions: { subject: S(''), date: req(DATE()), minutes: req(I(undefined, { gt: 0, le: 720 })) },
  };
  const NOTIF = {
    enabled: B(true), school: B(true), tutoring: B(true), exam: B(true), deadline: B(true), goals: B(true), study: B(true), custom: B(true),
    school_lead: I(30, { ge: 0, le: 720 }), tutoring_lead: I(45, { ge: 0, le: 720 }), exam_lead: I(60, { ge: 0, le: 1440 }), deadline_lead: I(720, { ge: 0, le: 4320 }),
    goals_time: TIME('07:00'), vibrate: B(true), sound: B(true),
  };
  const PROFILE = { name: S('Vanessa', { max: 40 }), school: S('SMA Dr. Wahidin Sudirohusodo Medan'), group: S('XII-4 SB'), dream_program: S('') };
  const ALL = { ...MODELS, notification_settings: NOTIF, users: PROFILE };

  /* validate(nama_model, data) -> { value } atau { error: 'loc: pesan; ...' } */
  function validate(name, data) {
    const spec = ALL[name]; if (!spec) throw new Error('Model tidak dikenal: ' + name);
    const errs = [], value = model(spec, data, '', errs);
    if (errs.length) return { error: errs.map(e => `${e.loc}: ${e.msg}`).join('; ') };
    return { value };
  }
  L.schema = { MODELS: Object.keys(MODELS), validate, EXPENSE_CATEGORIES: ['Food', 'Transportation', 'Education', 'Shopping', 'Entertainment', 'Personal care', 'Other'], INCOME_CATEGORIES: ['Allowance', 'Salary', 'Gift', 'Prize', 'Other'], EVENT_CATEGORIES: ['school', 'tutoring', 'exam', 'personal', 'deadline'] };
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof globalThis !== 'undefined' ? globalThis : window);
