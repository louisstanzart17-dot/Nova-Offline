/* Inti NOVA: helper, API, router, modal, toast. Tidak ada data bawaan: semua dari server. */
/* Fabric 5.3 memakai 'alphabetical' (tidak valid di Chrome baru) -> terjemahkan ke 'alphabetic'. */
(() => { const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'textBaseline'); if (d && d.set) Object.defineProperty(CanvasRenderingContext2D.prototype, 'textBaseline', { get: d.get, set(v) { d.set.call(this, v === 'alphabetical' ? 'alphabetic' : v); }, configurable: true }); })();
const N = { views: {}, acts: {}, state: { view: 'home', params: {} }, cur: null };
const WD = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'], WDL = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MON = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const CATS = { school: 'Sekolah', tutoring: 'Bimbel', exam: 'Ujian', personal: 'Pribadi', deadline: 'Tenggat' };
const EXP_CATS = { Food: 'Makanan', Transportation: 'Transportasi', Education: 'Pendidikan', Shopping: 'Belanja', Entertainment: 'Hiburan', 'Personal care': 'Perawatan diri', Other: 'Lainnya' };
const INC_CATS = { Allowance: 'Uang saku', Salary: 'Gaji', Gift: 'Hadiah', Prize: 'Hadiah lomba', Other: 'Lainnya' };
const PRIO = { high: 'Tinggi', normal: 'Sedang', low: 'Rendah' };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rp = n => 'Rp' + Math.round(n || 0).toLocaleString('id-ID');
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const fmtDate = s => { const d = parse(s); return `${WDL[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`; };
const fmtShort = s => { const d = parse(s); return `${d.getDate()} ${MON[d.getMonth()].slice(0, 3)}`; };
const greeting = () => { const h = new Date().getHours(); return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 19 ? 'Selamat sore' : 'Selamat malam'; };
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ic = (n, o) => ico(n, o);

/* ---------- API ---------- */
N.local = () => (window.NOVA_CONFIG && NOVA_CONFIG.mode === 'local') && !!window.NovaLocal && !localStorage.getItem('nova-api');
N.base = () => (localStorage.getItem('nova-api') || (window.NOVA_CONFIG && NOVA_CONFIG.apiBase) || '').replace(/\/$/, '');
N.token = () => localStorage.getItem('nova-token') || '';
N.url = p => N.base() + p;
N.fileUrl = p => N.local() ? NovaLocal.fileUrl(p) : N.url(p) + (N.token() ? `?t=${encodeURIComponent(N.token())}` : '');
N.online = true;
N.api = async (method, path, body, opt = {}) => {
  if (N.local()) {
    try { const r = await NovaLocal.request(method, path, body); return r === undefined ? null : JSON.parse(JSON.stringify(r)); }
    catch (e) { const err = new Error(e.message || 'Terjadi masalah.'); err.status = e.status; throw err; }
  }
  let r;
  try {
    r = await fetch(N.url('/api' + path), {
      method, headers: { ...(body !== undefined && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...(N.token() ? { Authorization: 'Bearer ' + N.token() } : {}) },
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body), keepalive: !!opt.keepalive,
    });
  } catch (e) { N.setOnline(false); const err = new Error('Server tidak terjangkau.'); err.offline = true; throw err; }
  N.setOnline(true);
  if (r.status === 401) { N.showLogin(); const err = new Error('Perlu masuk.'); err.auth = true; throw err; }
  if (!r.ok) { let m = r.statusText; try { const j = await r.json(); m = typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail); } catch { } const err = new Error(m); err.status = r.status; throw err; }
  return r.status === 204 ? null : r.json();
};
N.get = (p) => N.api('GET', p); N.post = (p, b) => N.api('POST', p, b); N.patch = (p, b) => N.api('PATCH', p, b); N.del = (p) => N.api('DELETE', p); N.put = (p, b) => N.api('PUT', p, b);
N.setOnline = v => { if (N.online !== v) { N.online = v; $('#offline').classList.toggle('hide', v); } };

/* ---------- toast & modal ---------- */
N.toast = (msg, o = {}) => {
  const t = document.createElement('div'); t.className = 'toast' + (o.err ? ' err' : '');
  t.innerHTML = `<span>${esc(msg)}</span>` + (o.undo ? '<button>Urungkan</button>' : '');
  if (o.undo) t.querySelector('button').onclick = () => { t.remove(); o.undo(); };
  $('#toast').append(t); setTimeout(() => t.remove(), o.undo ? 7000 : 3200);
};
N.fail = e => { if (!e.auth) N.toast(e.message || 'Terjadi masalah.', { err: true }); };
N.modal = (html, onopen) => { const m = $('#modal'); m.innerHTML = `<div class="sheet">${html}</div>`; m.classList.add('on'); m.onclick = e => { if (e.target === m) N.close(); }; onopen && onopen($('.sheet', m)); const f = $('input,select,textarea', m); f && setTimeout(() => f.focus(), 30); };
N.close = () => { const m = $('#modal'); m.classList.remove('on'); m.innerHTML = ''; };
document.addEventListener('keydown', e => { if (e.key === 'Escape') N.close(); });
N.confirm = (msg, yes = 'Ya, hapus') => new Promise(res => {
  N.modal(`<h2 class="display">${esc(msg)}</h2><div class="row" style="margin-top:16px"><button class="btn danger" id="cy">${esc(yes)}</button><button class="btn ghost" id="cn">Batal</button></div>`,
    s => { $('#cy', s).onclick = () => { N.close(); res(true); }; $('#cn', s).onclick = () => { N.close(); res(false); }; });
});
N.formData = form => {
  const o = {}; new FormData(form).forEach((v, k) => { o[k] = v; });
  $$('input[type=checkbox]', form).forEach(c => { o[c.name] = c.checked; });
  return o;
};

/* ---------- navigasi ---------- */
const NAV = [['home', 'Beranda', 'home'], ['calendar', 'Kalender', 'plan'], ['journal', 'Jurnal', 'pencil'], ['finance', 'Keuangan', 'wallet'], ['goals', 'Target', 'check'], ['academic', 'Akademik', 'cap'], ['insights', 'Insight', 'sparkle'], ['settings', 'Pengaturan', 'gear']];
N.buildNav = () => {
  $('#side').innerHTML = `<div class="brand"><div style="width:44px">${noviHTML('happy', { still: true, item: null })}</div><b>NOVA</b></div>` +
    NAV.map(([k, l, i]) => `<button class="nav" data-act="go" data-v="${k}">${ico(i)}<span>${l}</span></button>`).join('') +
    `<div class="side-foot">Teman belajar & penata hidupmu ♡<br>Ilustrasi kampus hanya tema inspirasi, bukan afiliasi resmi.</div>`;
  const bn = ['home', 'calendar', 'journal', 'finance', 'goals', 'academic', 'settings'];
  $('#bottomnav').innerHTML = NAV.filter(n => bn.includes(n[0])).map(([k, l, i]) => `<button data-act="go" data-v="${k}" aria-label="${l}">${ico(i)}<span>${l.slice(0, 7)}</span></button>`).join('');
  $('#top-novi').innerHTML = noviHTML('happy', { still: true, item: null });
  $('#btn-assist').innerHTML = ico('sparkle');
};
N.go = (view, params = {}) => {
  if (N.cur && N.cur.leave) { try { N.cur.leave(); } catch { } }
  N.state = { view, params };
  $$('[data-act=go]').forEach(b => b.removeAttribute('aria-current'));
  $$(`[data-act=go][data-v=${view}]`).forEach(b => b.setAttribute('aria-current', 'page'));
  $('#assist').classList.remove('open');
  N.render();
};
N.render = async () => {
  const main = $('#main'), v = N.views[N.state.view]; if (!v) return;
  const scroll = main.scrollTop; N.cur = v;
  try { await v.render(main, N.state.params); } catch (e) { if (!e.auth) { main.innerHTML = `<div class="card"><h2 class="display">Ups, ada kendala</h2><p class="muted">${esc(e.message)}</p><button class="btn" data-act="reload" style="margin-top:10px">Coba lagi</button></div>`; } }
  main.scrollTop = scroll;
};
N.refresh = () => { if (N.cur && N.cur.noRefresh) return; return N.render(); };
N.acts.go = el => N.go(el.dataset.v);
N.acts.reload = () => N.render();
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = N.acts[el.dataset.act]; if (fn) { e.preventDefault(); Promise.resolve(fn(el, e)).catch(N.fail); }
});

/* ---------- login ---------- */
N.showLogin = () => { const sp = $('#splash'); if (sp) sp.remove(); $('#login').classList.add('on'); $('#loginserver').value = localStorage.getItem('nova-api') || ''; };
N.initLogin = () => {
  $('#login-novi').innerHTML = noviHTML('happy');
  $('#loginform').onsubmit = async e => {
    e.preventDefault(); $('#loginerr').textContent = '';
    const srv = $('#loginserver').value.trim(); if (srv) localStorage.setItem('nova-api', srv); else localStorage.removeItem('nova-api');
    try { const r = await fetch(N.url('/api/login'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ passcode: $('#pass').value }) });
      if (!r.ok) { $('#loginerr').textContent = (await r.json()).detail || 'Gagal masuk.'; return; }
      localStorage.setItem('nova-token', (await r.json()).token); $('#login').classList.remove('on'); $('#pass').value = ''; N.start();
    } catch { $('#loginerr').textContent = 'Server tidak terjangkau. Periksa alamat server.'; }
  };
};

/* ---------- helper data bersama ---------- */
N.list = (col, q = '') => N.get(`/${col}${q ? '?' + q : ''}`);
N.toggleDone = async (col, id, done) => { await N.patch(`/${col}/${id}`, col === 'goals' ? { done, progress: done ? 100 : 0 } : { done }); if (col === 'goals' && done) N.toast('Satu target selesai! ♡'); N.refresh(); N.assistRefresh && N.assistRefresh(); };
N.mood = (done, total) => !total ? 'happy' : done === total ? 'celebrating' : done > 0 ? 'encouraging' : 'happy';
N.chart = (canvas, cfg) => { if (canvas._c) canvas._c.destroy(); Chart.defaults.font.family = "'Zen Maru Gothic',system-ui,sans-serif"; Chart.defaults.color = '#76604F'; canvas._c = new Chart(canvas, cfg); return canvas._c; };
N.COLORS = ['#B7A0EE', '#F4B3C8', '#F6D87A', '#A9CBA0', '#9CC3EC', '#E9A99F', '#C9B8A8'];
N.download = (blobOrUrl, name) => { const a = document.createElement('a'); a.href = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl); a.download = name; document.body.append(a); a.click(); a.remove(); };
N.catChip = (e) => `<span class="chip c-${e.category}">${esc(e.start ? e.start + ' ' : '')}${esc(e.title)}</span>`;
