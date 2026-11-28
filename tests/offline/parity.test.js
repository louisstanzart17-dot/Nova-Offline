// Membandingkan hasil mesin offline (JS) dengan hasil backend Python (parity.json). Jalankan: node tests/offline/parity.test.js
const fs = require('fs'), path = require('path');
for (const f of ['db', 'schema', 'logic', 'tools']) require(path.join(__dirname, '../../frontend/local', f + '.js'));
const L = globalThis.NovaLocal;
const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'parity.json'), 'utf8'));
const nowMs = Date.parse(data.now);
L.nowMs = () => nowMs;
const norm = v => JSON.parse(JSON.stringify(v));
function diff(a, b, p = '') {
  if (a === b) return null;
  if (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-9) return null;
  if (a === null || b === null || typeof a !== typeof b || typeof a !== 'object') return `${p}: JS=${JSON.stringify(a)} PY=${JSON.stringify(b)}`;
  if (Array.isArray(a) !== Array.isArray(b)) return `${p}: tipe array berbeda`;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) { const d = diff(a[k], b[k], p + '/' + k); if (d) return d; }
  return null;
}
(async () => {
  await L.init(); L._reset && L._reset();
  for (const [col, docs] of Object.entries(data.docs)) docs.forEach(d => L.store.restore(col, d));
  const tb = new L.ToolBox(L.store);
  const run = {
    expand_events: (a, b) => L.expandEvents(L.store.list('events'), a, b),
    calendar_map: (a, b) => L.calendarMap(L.store, a, b),
    get_schedule: (a, b) => tb.get_schedule({ date_from: a, date_to: b }),
    get_calendar_events: (a, b) => tb.get_calendar_events({ date_from: a, date_to: b }),
    find_conflicts: (d, s, m, e, x) => L.findConflicts(L.store, d, s, m, e, x),
    finance_summary: m => L.financeSummary(L.store, m),
    monthly_savings_need: t => L.monthlySavingsNeed(L.store, t),
    suggest_reward_budget: () => L.suggestRewardBudget(L.store),
    evaluate_purchase: (n, p, r) => L.evaluatePurchase(L.store, n, p, r),
    notify_plan_14: d => L.buildPlan(L.store, d, nowMs),
    notify_plan_30: d => L.buildPlan(L.store, d, nowMs),
    academic_overview: t => L.academicOverview(L.store, t),
    create_study_plan: a => tb.create_study_plan(a),
    get_daily_recap: d => tb.get_daily_recap({ date: d }),
    nid: (...rows) => rows.map(r => L.nid(...r)),
    find_task: q => { const [d, e] = tb._find('tasks', null, q); return { ok: !e, id: d ? d.id : null, err: e ? e.error : null, cand: e && e.candidates ? e.candidates.map(c => c.id) : [] }; },
  };
  let fail = 0;
  data.cases.forEach((c, i) => {
    let got; try { got = norm(run[c.name](...c.args)); } catch (e) { got = 'EXC ' + e.stack.split('\n').slice(0, 3).join(' | '); }
    const d = typeof got === 'string' ? got : diff(got, c.expected);
    if (d) { fail++; console.log(`✗ #${i} ${c.name} ${JSON.stringify(c.args).slice(0, 80)}\n   ${d}`); }
  });
  console.log(`${data.cases.length - fail}/${data.cases.length} kasus sama dengan Python`);
  process.exit(fail ? 1 : 0);
})();
