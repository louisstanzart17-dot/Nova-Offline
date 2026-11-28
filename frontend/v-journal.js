/* Jurnal scrapbook: kanvas Fabric.js sungguhan, autosave, banyak halaman, ekspor PNG/PDF. */
const PW = 1000, PH = 1400, FONTS = ['Mali', 'Zen Maru Gothic', 'Mochiy Pop One', 'Caveat', 'Pacifico', 'Georgia', 'Courier New'];
const MOODS = [['', 'Suasana hati'], ['senang', 'Senang'], ['semangat', 'Semangat'], ['biasa', 'Biasa saja'], ['capek', 'Capek'], ['sedih', 'Sedih']];
const BGS = { cream: ['Krem', '#FFF9EF'], dots: ['Titik', '#FFF9EF'], grid: ['Kotak', '#FFFDF8'], lines: ['Garis', '#FFFDF8'], lav: ['Lavender', '#F3EDFE'], pink: ['Pink', '#FDF1F6'], butter: ['Butter', '#FFF8DA'], sage: ['Sage', '#F2F7EE'], white: ['Putih', '#FFFFFF'] };
const SHAPE_FILLS = ['#DCCCFB', '#F6DCE7', '#FFEBA8', '#DDE9D5', '#CFE3FA'];
const TAPES = ['#DCCCFB', '#F6DCE7', '#FFEBA8', '#DDE9D5', '#CFE3FA', '#F4B3C8'];
const EXTRA = ['selectable', 'evented'];
const J = N.J = { entries: [], pages: [], entry: null, page: null, idx: 0, cv: null, tool: 'select', hist: [], hi: -1, loading: false, dirty: false, timer: null, penSeen: false, shapeI: 0, saving: null, color: '#49434C', size: 6 };

const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const svgImg = (svg, w = 300) => 'data:image/svg+xml;utf8,' + encodeURIComponent(svg.replace('<svg ', `<svg width="${w}" height="${w}" `));
const STICKERS = [
  ['Bintang', `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M50 8l12 27 29 3-22 20 7 29-26-15-26 15 7-29L9 38l29-3z" fill="#FFD966" stroke="#C99A1F" stroke-width="4" stroke-linejoin="round"/></svg>`],
  ['Hati', `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M50 86S10 62 10 34a21 21 0 0 1 40-9 21 21 0 0 1 40 9c0 28-40 52-40 52z" fill="#F4B3C8" stroke="#D9779B" stroke-width="4" stroke-linejoin="round"/></svg>`],
  ['Awan', `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M26 70a16 16 0 0 1 2-32 22 22 0 0 1 42-4 18 18 0 0 1 4 36z" fill="#CFE3FA" stroke="#4F83BE" stroke-width="4" stroke-linejoin="round"/></svg>`],
  ['Bulan', `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M70 82A36 36 0 0 1 38 14a40 40 0 1 0 32 68z" fill="#FFEBA8" stroke="#B8921B" stroke-width="4" stroke-linejoin="round"/></svg>`],
  ['Bunga', `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><g fill="#F6DCE7" stroke="#D9779B" stroke-width="3"><circle cx="50" cy="24" r="15"/><circle cx="76" cy="44" r="15"/><circle cx="66" cy="74" r="15"/><circle cx="34" cy="74" r="15"/><circle cx="24" cy="44" r="15"/></g><circle cx="50" cy="52" r="13" fill="#FFD966" stroke="#C99A1F" stroke-width="3"/></svg>`],
  ['Kilau', `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M50 6c4 30 14 40 44 44-30 4-40 14-44 44-4-30-14-40-44-44 30-4 40-14 44-44z" fill="#DCCCFB" stroke="#7F63C9" stroke-width="4" stroke-linejoin="round"/></svg>`],
  ['Buku', `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M12 22h34a6 6 0 0 1 4 2 6 6 0 0 1 4-2h34v58H54a6 6 0 0 0-4 2 6 6 0 0 0-4-2H12z" fill="#DDE9D5" stroke="#5F8A52" stroke-width="4" stroke-linejoin="round"/><path d="M50 24v58" stroke="#5F8A52" stroke-width="4"/></svg>`],
  ['Cangkir', `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M18 36h50v26a18 18 0 0 1-18 18H36a18 18 0 0 1-18-18z" fill="#FFF4DE" stroke="#9B8275" stroke-width="4" stroke-linejoin="round"/><path d="M68 42h8a10 10 0 0 1 0 22h-8" fill="none" stroke="#9B8275" stroke-width="4"/><path d="M32 24c-4-6 4-8 0-14M48 24c-4-6 4-8 0-14" fill="none" stroke="#B7A0EE" stroke-width="3.5" stroke-linecap="round"/></svg>`],
  ['Pelangi', `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><g fill="none" stroke-width="8"><path d="M10 80A40 40 0 0 1 90 80" stroke="#F4B3C8"/><path d="M20 80A30 30 0 0 1 80 80" stroke="#FFD966"/><path d="M30 80A20 20 0 0 1 70 80" stroke="#A9CBA0"/></g></svg>`],
  ['Topi wisuda', `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M8 40L50 20l42 20-42 20z" fill="#B7A0EE" stroke="#7F63C9" stroke-width="4" stroke-linejoin="round"/><path d="M26 52v16c0 6 11 12 24 12s24-6 24-12V52" fill="#DCCCFB" stroke="#7F63C9" stroke-width="4"/><path d="M90 40v22" stroke="#C99A1F" stroke-width="4" stroke-linecap="round"/></svg>`],
];
const NOVI_MOODS = [['Senang', 'happy'], ['Merayakan', 'celebrating'], ['Belajar', 'studying'], ['Ngantuk', 'sleepy'], ['Semangat', 'encouraging'], ['Berpikir', 'thinking'], ['Bingung', 'confused']];

const rel = u => (u || '').replace(/^https?:\/\/[^/]+/, '').replace(/\?t=[^&]*$/, '').replace(/^.*?(\/api\/files\/)/, '$1');
const walk = (objs, f) => (objs || []).forEach(o => { f(o); if (o.objects) walk(o.objects, f); });
const jOut = j => { walk(j.objects, o => { if (o.type === 'image' && o.src && o.src.includes('/api/files/')) o.src = rel(o.src); }); return j; };
const jIn = j => { walk(j.objects, o => { if (o.type === 'image' && o.src && o.src.startsWith('/api/files/')) o.src = N.fileUrl(o.src); }); return j; };

N.views.journal = {
  noRefresh: true,
  async render(el, params) {
    J.disposed = false;
    const [entries, pages] = await Promise.all([N.list('journal-entries'), N.list('journal-pages')]);
    J.entries = entries.sort((a, b) => b.date.localeCompare(a.date)); J.allPages = pages;
    if (params.date) {
      let e = J.entries.find(x => x.date === params.date);
      if (!e) { try { e = await N.post('/journal-entries', { date: params.date }); } catch (x) { N.fail(x); } J.entries = await N.list('journal-entries'); J.entries.sort((a, b) => b.date.localeCompare(a.date)); J.allPages = await N.list('journal-pages'); }
      if (e) J.selId = e.id; N.state.params = {};
    }
    if (!J.selId || !J.entries.find(e => e.id === J.selId)) J.selId = (J.entries[0] || {}).id || null;
    el.innerHTML = `<div class="stack"><div class="row wrap"><h1 class="display grow">Jurnal</h1><button class="btn" data-act="jNew">${ico('plus')}Jurnal baru</button></div>
      <div class="card" style="padding:10px 12px"><div class="row"><input class="inp" id="jsearch" type="search" placeholder="Cari tanggal, judul, atau isi…" aria-label="Cari jurnal" style="max-width:230px;flex:none"><div class="j-list" id="jlist"></div></div></div><div id="jedit"></div></div>`;
    $('#jsearch', el).oninput = () => N.jList();
    N.jList();
    await N.jOpen(J.selId);
  },
  async leave() {
    if (J.cv && J.dirty) { try { N.jSaveSync(); } catch { } }
    if (J.cv) { const c = J.cv; J.cv = null; setTimeout(() => c.dispose(), 400); }
    clearTimeout(J.timer); J.disposed = true; window.removeEventListener('resize', N.jFit); window.removeEventListener('paste', N.jPaste);
  },
  async beforeChat() { if (J.cv && J.dirty) await N.jSave(); },
};

N.jList = () => {
  const q = ($('#jsearch') || { value: '' }).value.trim().toLowerCase();
  const textOf = id => J.allPages.filter(p => p.entry_id === id).flatMap(p => ((p.canvas || {}).objects || []).filter(o => o.text).map(o => o.text)).join(' ').toLowerCase();
  const list = J.entries.filter(e => !q || e.date.includes(q) || fmtDate(e.date).toLowerCase().includes(q) || (e.title || '').toLowerCase().includes(q) || (e.mood || '').includes(q) || textOf(e.id).includes(q));
  $('#jlist').innerHTML = list.length ? list.map(e => { const p = J.allPages.filter(x => x.entry_id === e.id).sort((a, b) => a.index - b.index)[0]; return `<button class="j-item ${e.id === J.selId ? 'sel' : ''}" data-act="jPick" data-id="${e.id}">${p && p.thumbnail ? `<img src="${p.thumbnail}" alt="">` : '<span class="j-thumb"></span>'}<span class="grow"><b class="small">${esc(e.title || 'Tanpa judul')}</b><br><span class="tiny muted">${fmtShort(e.date)} ${e.date.slice(0, 4)}${e.mood ? ' · ' + esc(e.mood) : ''}</span></span></button>`; }).join('') : `<div class="empty tiny">${q ? 'Tidak ada yang cocok.' : 'Belum ada jurnal.'}</div>`;
};
N.acts.jPick = async el => { if (J.cv && J.dirty) await N.jSave(); J.selId = el.dataset.id; N.jList(); await N.jOpen(J.selId); };
N.acts.jNew = () => N.modal(`<h2 class="display">Jurnal baru</h2><form id="jf" class="stack" style="margin-top:10px"><label class="field">Tanggal<input type="date" name="date" value="${today()}" required></label><div class="row"><button class="btn" type="submit">Buat</button><button class="btn ghost" type="button" data-act="closeM">Batal</button></div></form>`, s => {
  $('#jf', s).onsubmit = async ev => { ev.preventDefault(); const d = N.formData(ev.target).date; N.close(); if (J.cv && J.dirty) await N.jSave(); N.go('journal', { date: d }); };
});

N.jOpen = async id => {
  const host = $('#jedit'); if (J.cv) { J.cv.dispose(); J.cv = null; }
  J.entry = J.entries.find(e => e.id === id);
  if (!J.entry) { host.innerHTML = `<div class="card"><div class="empty">Belum ada jurnal.<br>Buat jurnal pertamamu dengan tombol "Jurnal baru".</div></div>`; return; }
  J.pages = (await N.list('journal-pages', 'entry_id=' + J.entry.id)).sort((a, b) => a.index - b.index);
  if (!J.pages.length) J.pages = [await N.post('/journal-pages', { entry_id: J.entry.id, index: 0 })];
  J.idx = 0; J.page = J.pages[0]; J.hist = []; J.hi = -1; J.dirty = false;
  const t = (id, label, icon, extra = '') => `<button class="tool" id="${id}" title="${label}" aria-label="${label}" ${extra}>${icon}</button>`;
  host.innerHTML = `<div class="card" style="padding:12px 14px"><div class="row wrap"><input class="inp grow" id="jtitle" maxlength="200" placeholder="Judul jurnal hari ini" value="${esc(J.entry.title)}" style="min-width:160px;font-family:var(--f-hand);font-size:18px"><select class="inp" id="jmood" style="width:auto">${MOODS.map(([v, l]) => `<option value="${v}" ${J.entry.mood === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="row wrap" style="margin-top:8px"><span class="tiny muted grow">${fmtDate(J.entry.date)} · <span id="jstat">Tersimpan</span></span><button class="btn sm ghost" data-act="jPng">PNG</button><button class="btn sm ghost" data-act="jPdf">PDF</button><button class="btn sm danger" data-act="jDel" aria-label="Hapus jurnal">${ico('trash')}</button></div></div>
    <div class="tools" role="toolbar" aria-label="Alat jurnal" style="margin-top:10px">
      ${t('t-select', 'Pilih & geser', '↖')}${t('t-pen', 'Pena', '🖊')}${t('t-pencil', 'Pensil', '✏️')}${t('t-hl', 'Stabilo', '🖍')}${t('t-erase', 'Penghapus coretan', '⌫')}<span class="sep"></span>
      <input type="color" id="c-col" value="${J.color}" aria-label="Warna"><label class="tiny muted">Tebal <input type="range" id="c-size" min="1" max="40" value="${J.size}"></label><span class="sep"></span>
      ${t('t-text', 'Tambah teks', '<b>Aa</b>')}<select id="c-font" aria-label="Font">${FONTS.map(f => `<option style="font-family:'${f}'">${f}</option>`).join('')}</select><input type="number" id="c-fs" min="10" max="200" value="34" style="width:62px;height:36px;border:2px solid var(--line);border-radius:12px" aria-label="Ukuran teks">
      ${t('t-b', 'Tebal', '<b>B</b>')}${t('t-i', 'Miring', '<i>I</i>')}${t('t-u', 'Garis bawah', '<u>U</u>')}<span class="sep"></span>
      <label class="tool" title="Foto" style="cursor:pointer">🖼<input type="file" id="c-photo" accept="image/*" multiple class="sr"></label>${t('t-sticker', 'Stiker', '⭐')}${t('t-shape', 'Bentuk', '◼')}${t('t-tape', 'Selotip washi', '🎀')}${t('t-bg', 'Latar halaman', '🎨')}<span class="sep"></span>
      ${t('t-undo', 'Urungkan', ico('undo'))}${t('t-redo', 'Ulangi', ico('undo').replace('<svg', '<svg style="transform:scaleX(-1)"'))}${t('t-front', 'Ke depan', ico('up'))}${t('t-back', 'Ke belakang', ico('down'))}${t('t-del', 'Hapus objek', ico('trash'))}</div>
    <div class="stage" id="stage"><canvas id="cv"></canvas></div>
    <div class="pages" id="pages"></div><p class="tiny muted" style="margin-top:6px">Seret foto ke kanvas untuk menambah. Klik dua kali pada teks untuk mengedit. Penghapus coretan menghapus satu goresan penuh.</p>`;
  N.jPagesBar(); N.jInitCanvas(); await N.jLoadPage();
  $('#jtitle').onchange = async e => { J.entry = await N.patch('/journal-entries/' + J.entry.id, { title: e.target.value }); const i = J.entries.findIndex(x => x.id === J.entry.id); J.entries[i] = J.entry; N.jList(); };
  $('#jmood').onchange = async e => { J.entry = await N.patch('/journal-entries/' + J.entry.id, { mood: e.target.value }); const i = J.entries.findIndex(x => x.id === J.entry.id); J.entries[i] = J.entry; N.jList(); };
};

N.jPagesBar = () => {
  $('#pages').innerHTML = `<span class="tiny muted">Halaman</span>${J.pages.map((p, i) => `<button class="pgbtn" ${i === J.idx ? 'aria-current="true"' : ''} data-act="jPage" data-i="${i}">${i + 1}</button>`).join('')}<button class="btn sm ghost" data-act="jAddPage" ${J.pages.length >= 50 ? 'disabled' : ''}>${ico('plus')}Halaman</button>${J.pages.length > 1 ? '<button class="btn sm ghost" data-act="jDelPage">Hapus halaman ini</button>' : ''}`;
};
N.acts.jPage = async el => { await N.jSave(); J.idx = +el.dataset.i; J.page = J.pages[J.idx]; J.hist = []; J.hi = -1; N.jPagesBar(); await N.jLoadPage(); };
N.acts.jAddPage = async () => { await N.jSave(); const p = await N.post('/journal-pages', { entry_id: J.entry.id, index: J.pages.length, background: J.page.background }); J.pages.push(p); await N.patch('/journal-entries/' + J.entry.id, { page_count: J.pages.length }); J.idx = J.pages.length - 1; J.page = p; J.hist = []; J.hi = -1; N.jPagesBar(); await N.jLoadPage(); };
N.acts.jDelPage = async () => {
  if (!(await N.confirm(`Hapus halaman ${J.idx + 1}?`))) return;
  await N.del('/journal-pages/' + J.page.id); J.pages.splice(J.idx, 1);
  for (let i = 0; i < J.pages.length; i++) if (J.pages[i].index !== i) { J.pages[i].index = i; await N.patch('/journal-pages/' + J.pages[i].id, { index: i }); }
  await N.patch('/journal-entries/' + J.entry.id, { page_count: J.pages.length }); J.idx = Math.max(0, J.idx - 1); J.page = J.pages[J.idx]; J.hist = []; J.hi = -1; J.dirty = false; N.jPagesBar(); await N.jLoadPage();
};
N.acts.jDel = async () => { if (!(await N.confirm('Hapus seluruh jurnal ini beserta semua halamannya?'))) return; J.dirty = false; await N.del('/journal-entries/' + J.entry.id); J.selId = null; N.toast('Jurnal dihapus'); N.render(); };

N.jStatus = (t, err) => { const s = $('#jstat'); if (s) { s.textContent = t; s.style.color = err ? 'var(--red-d)' : ''; } };
N.jFit = () => { const st = $('#stage'); if (!st || !J.cv) return; const w = Math.min(820, st.clientWidth - 28), sc = w / PW; J.cv.setDimensions({ width: (PW * sc) + 'px', height: (PH * sc) + 'px' }, { cssOnly: true }); };

N.jInitCanvas = () => {
  fabric.Object.prototype.set({ transparentCorners: false, cornerColor: '#7F63C9', cornerStrokeColor: '#fff', cornerStyle: 'circle', borderColor: '#7F63C9', cornerSize: 13, touchCornerSize: 30, padding: 4 });
  const cv = J.cv = new fabric.Canvas('cv', { width: PW, height: PH, preserveObjectStacking: true, backgroundColor: '#FFF9EF', allowTouchScrolling: false, stopContextMenu: true });
  window.addEventListener('resize', N.jFit); window.addEventListener('paste', N.jPaste); N.jFit();
  Promise.all(FONTS.map(f => document.fonts && document.fonts.load(`24px "${f}"`))).then(() => cv.requestRenderAll()).catch(() => { });
  const ch = () => { if (!J.loading) N.jChanged(); };
  ['object:added', 'object:removed', 'object:modified', 'text:changed'].forEach(ev => cv.on(ev, ch));
  cv.on('path:created', e => { if (J.tool === 'hl') e.path.globalCompositeOperation = 'multiply'; });
  cv.on('selection:created', N.jSyncTools); cv.on('selection:updated', N.jSyncTools); cv.on('selection:cleared', N.jSyncTools);
  // penghapus coretan
  let erasing = false; const kill = e => { const t = cv.findTarget(e.e, false); if (t && t.type === 'path') { cv.remove(t); } };
  cv.on('mouse:down', e => { if (J.tool === 'erase') { erasing = true; kill(e); } }); cv.on('mouse:move', e => { if (J.tool === 'erase' && erasing) kill(e); }); cv.on('mouse:up', () => { erasing = false; });
  // stylus: abaikan sentuhan jari saat menggambar, jika pena pernah terdeteksi
  const up = cv.upperCanvasEl;
  up.addEventListener('pointerdown', e => { if (e.pointerType === 'pen') J.penSeen = true; }, true);
  up.addEventListener('touchstart', e => { if (J.penSeen && cv.isDrawingMode && e.touches[0] && e.touches[0].touchType === 'direct') { e.stopImmediatePropagation(); e.preventDefault(); } }, { capture: true, passive: false });
  const st = $('#stage');
  ['dragenter', 'dragover'].forEach(n => st.addEventListener(n, e => { e.preventDefault(); st.classList.add('dropzone'); }));
  ['dragleave', 'drop'].forEach(n => st.addEventListener(n, e => { e.preventDefault(); st.classList.remove('dropzone'); }));
  st.addEventListener('drop', e => N.jFiles([...e.dataTransfer.files]));
  N.jBind();
};
N.jPaste = e => { const fs = [...(e.clipboardData || { files: [] }).files].filter(f => f.type.startsWith('image/')); if (fs.length) { e.preventDefault(); N.jFiles(fs); } };

N.jLoadPage = async () => {
  const cv = J.cv; J.loading = true; const data = JSON.parse(JSON.stringify(J.page.canvas && J.page.canvas.objects ? J.page.canvas : { version: '5.3.0', objects: [] }));
  await new Promise(res => cv.loadFromJSON(jIn(data), () => { N.jBg(J.page.background || 'cream'); cv.renderAll(); res(); }));
  J.loading = false; J.dirty = false; N.jStatus('Tersimpan'); J.hist = [N.jSnap()]; J.hi = 0; N.jSetTool('select'); N.jBtns();
};
N.jBg = key => {
  const cv = J.cv, [, col] = BGS[key] || BGS.cream; J.page.background = key;
  if (['dots', 'grid', 'lines'].includes(key)) {
    const t = document.createElement('canvas'); t.width = t.height = 40; const c = t.getContext('2d'); c.fillStyle = col; c.fillRect(0, 0, 40, 40); c.strokeStyle = c.fillStyle = '#E3D6BD';
    if (key === 'dots') { c.beginPath(); c.arc(20, 20, 2.2, 0, 7); c.fill(); } else if (key === 'grid') { c.lineWidth = 1.2; c.strokeRect(0, 0, 40, 40); } else { c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, 39); c.lineTo(40, 39); c.stroke(); }
    cv.setBackgroundColor(new fabric.Pattern({ source: t, repeat: 'repeat' }), () => cv.requestRenderAll());
  } else cv.setBackgroundColor(col, () => cv.requestRenderAll());
};

/* ---- riwayat & simpan ---- */
N.jChanged = () => {
  J.dirty = true; N.jStatus('Menyimpan…');
  clearTimeout(J.hTimer); J.hTimer = setTimeout(() => { const s = N.jSnap(); if (s !== J.hist[J.hi]) { J.hist = J.hist.slice(0, J.hi + 1); J.hist.push(s); if (J.hist.length > 40) J.hist.shift(); J.hi = J.hist.length - 1; N.jBtns(); } }, 250);
  clearTimeout(J.timer); J.timer = setTimeout(() => N.jSave(), 1200);
};
N.jSnap = () => JSON.stringify({ o: jOut(J.cv.toJSON()), bg: J.page.background || 'cream' });
N.jBtns = () => { const u = $('#t-undo'), r = $('#t-redo'); if (u) u.disabled = J.hi <= 0; if (r) r.disabled = J.hi >= J.hist.length - 1; };
N.jRestore = async i => { J.hi = i; J.loading = true; const snap = JSON.parse(J.hist[i]), d = snap.o; J.page.background = snap.bg; await new Promise(res => J.cv.loadFromJSON(jIn(d), () => { N.jBg(snap.bg); J.cv.renderAll(); res(); })); J.loading = false; N.jBtns(); J.dirty = true; clearTimeout(J.timer); J.timer = setTimeout(() => N.jSave(), 800); N.jStatus('Menyimpan…'); };
N.jPayload = () => { const cv = J.cv; cv.discardActiveObject(); cv.renderAll(); return { canvas: jOut(cv.toJSON()), background: J.page.background || 'cream', thumbnail: cv.toDataURL({ format: 'jpeg', quality: .5, multiplier: .18 }) }; };
N.jSave = async () => {
  if (!J.cv || !J.page || !J.dirty) return; clearTimeout(J.timer);
  const body = N.jPayload(), pid = J.page.id; J.dirty = false;
  try {
    const saved = await N.patch('/journal-pages/' + pid, body); const i = J.pages.findIndex(p => p.id === pid); if (i >= 0) J.pages[i] = saved; if (J.page.id === pid) J.page = saved;
    const k = (J.allPages || []).findIndex(p => p.id === pid); if (k >= 0) J.allPages[k] = saved; else (J.allPages = J.allPages || []).push(saved);
    N.jStatus('Tersimpan ✓'); if (!J.disposed) N.jList();
  } catch (e) { J.dirty = true; N.jStatus(e.offline ? 'Belum tersimpan (server tidak terjangkau), mencoba lagi…' : 'Gagal menyimpan: ' + e.message, true); clearTimeout(J.timer); J.timer = setTimeout(() => N.jSave(), 5000); }
};
N.jSaveSync = () => { const body = N.jPayload(); J.dirty = false; N.api('PATCH', '/journal-pages/' + J.page.id, body, { keepalive: false }).catch(() => { }); };
window.addEventListener('beforeunload', e => { if (J.cv && J.dirty) { e.preventDefault(); e.returnValue = ''; } });

/* ---- alat ---- */
N.jSetTool = t => {
  const cv = J.cv; if (!cv) return; J.tool = t; cv.isDrawingMode = ['pen', 'pencil', 'hl'].includes(t); cv.selection = t === 'select'; cv.defaultCursor = t === 'erase' ? 'crosshair' : 'default';
  cv.getObjects().forEach(o => { o.selectable = t === 'select'; });
  if (t !== 'select') cv.discardActiveObject();
  if (cv.isDrawingMode) { const b = new fabric.PencilBrush(cv), w = J.size; b.strokeLineCap = 'round'; b.strokeLineJoin = 'round'; if (t === 'pen') { b.color = J.color; b.width = w; } else if (t === 'pencil') { b.color = hexA(J.color, .75); b.width = Math.max(1, w * .6); } else { b.color = hexA(J.color === '#49434C' ? '#F4B3C8' : J.color, .4); b.width = w * 3; b.strokeLineCap = 'square'; } cv.freeDrawingBrush = b; }
  [['select', 't-select'], ['pen', 't-pen'], ['pencil', 't-pencil'], ['hl', 't-hl'], ['erase', 't-erase']].forEach(([k, id]) => { const b = $('#' + id); if (b) b.setAttribute('aria-pressed', k === t); });
  cv.requestRenderAll();
};
const isText = o => o && (o.type === 'textbox' || o.type === 'i-text');
N.jSyncTools = () => {
  const o = J.cv && J.cv.getActiveObject(); if (!isText(o)) { ['t-b', 't-i', 't-u'].forEach(i => $('#' + i) && $('#' + i).setAttribute('aria-pressed', false)); return; }
  $('#c-font').value = o.fontFamily; $('#c-fs').value = Math.round(o.fontSize * (o.scaleY || 1)); if (/^#[0-9a-f]{6}$/i.test(o.fill)) $('#c-col').value = o.fill;
  $('#t-b').setAttribute('aria-pressed', o.fontWeight === 'bold'); $('#t-i').setAttribute('aria-pressed', o.fontStyle === 'italic'); $('#t-u').setAttribute('aria-pressed', !!o.underline);
};
const applyText = (prop, val) => { const o = J.cv.getActiveObject(); if (!isText(o)) return false; if (o.isEditing && o.selectionStart !== o.selectionEnd) o.setSelectionStyles({ [prop]: val }); else o.set(prop, val); o.setCoords(); J.cv.requestRenderAll(); J.cv.fire('object:modified', { target: o }); return true; };
const center = o => { const cv = J.cv; o.set({ left: PW / 2 - o.getScaledWidth() / 2 + (Math.random() * 60 - 30), top: PH / 3 - o.getScaledHeight() / 2 + (Math.random() * 80 - 40) }); o.setCoords(); cv.add(o); cv.setActiveObject(o); N.jSetTool('select'); cv.setActiveObject(o); cv.requestRenderAll(); };
N.jAddImage = (url, scaleTo = 420) => new Promise(res => fabric.Image.fromURL(url, img => { if (!img || !img.width) return res(); img.scaleToWidth(Math.min(scaleTo, img.width > scaleTo ? scaleTo : img.width * 1.2)); center(img); res(img); }, { crossOrigin: 'anonymous' }));
N.jFiles = async files => {
  files = files.filter(f => f.type.startsWith('image/')); if (!files.length) return;
  for (const f of files) {
    if (f.size > 8 * 1024 * 1024) { N.toast(`${f.name} terlalu besar (maks 8 MB).`, { err: true }); continue; }
    try { N.jStatus('Mengunggah foto…'); const fd = new FormData(); fd.append('file', f); const a = await N.api('POST', '/upload?entry_id=' + J.entry.id, fd); await N.jAddImage(N.fileUrl(a.url), 460); } catch (e) { N.fail(e); N.jStatus('Foto gagal diunggah', true); }
  }
};

N.jBind = () => {
  const cv = J.cv, on = (id, ev, fn) => { const e = $('#' + id); if (e) e[ev] = fn; };
  [['t-select', 'select'], ['t-pen', 'pen'], ['t-pencil', 'pencil'], ['t-hl', 'hl'], ['t-erase', 'erase']].forEach(([id, t]) => on(id, 'onclick', () => N.jSetTool(t)));
  on('c-col', 'oninput', e => { J.color = e.target.value; const o = cv.getActiveObject(); if (o) { if (isText(o)) applyText('fill', J.color); else if (o.type !== 'image' && o.type !== 'path') { o.set('fill', J.color); cv.fire('object:modified', { target: o }); cv.requestRenderAll(); } else if (o.type === 'path') { o.set('stroke', J.color); cv.fire('object:modified', { target: o }); cv.requestRenderAll(); } } if (cv.isDrawingMode) N.jSetTool(J.tool); });
  on('c-size', 'oninput', e => { J.size = +e.target.value; const o = cv.getActiveObject(); if (o && o.type === 'path') { o.set('strokeWidth', J.size); cv.fire('object:modified', { target: o }); cv.requestRenderAll(); } if (cv.isDrawingMode) N.jSetTool(J.tool); });
  on('t-text', 'onclick', () => { const t = new fabric.Textbox('Ketuk dua kali untuk menulis', { width: 520, fontFamily: $('#c-font').value, fontSize: +$('#c-fs').value || 34, fill: J.color, lineHeight: 1.25 }); center(t); t.enterEditing(); t.selectAll(); });
  on('c-font', 'onchange', e => applyText('fontFamily', e.target.value)); on('c-fs', 'onchange', e => applyText('fontSize', Math.max(10, Math.min(200, +e.target.value || 34))));
  on('t-b', 'onclick', () => { const o = cv.getActiveObject(); if (isText(o)) applyText('fontWeight', o.fontWeight === 'bold' ? 'normal' : 'bold'), N.jSyncTools(); });
  on('t-i', 'onclick', () => { const o = cv.getActiveObject(); if (isText(o)) applyText('fontStyle', o.fontStyle === 'italic' ? 'normal' : 'italic'), N.jSyncTools(); });
  on('t-u', 'onclick', () => { const o = cv.getActiveObject(); if (isText(o)) applyText('underline', !o.underline), N.jSyncTools(); });
  on('c-photo', 'onchange', e => { N.jFiles([...e.target.files]); e.target.value = ''; });
  on('t-sticker', 'onclick', () => N.jPalette('Stiker', [...STICKERS.map(([n, s]) => [n, s, () => N.jAddImage(svgImg(s), 220)]), ...NOVI_MOODS.map(([n, m]) => ['NOVI ' + n, noviSVG(m, { item: null }), () => N.jAddImage(svgImg(noviSVG(m, { item: null }), 400), 260)])]));
  on('t-shape', 'onclick', () => N.jPalette('Bentuk', [['Persegi', '<svg viewBox="0 0 40 40"><rect x="6" y="6" width="28" height="28" rx="6" fill="#DCCCFB" stroke="#49434C" stroke-width="2"/></svg>', () => N.jShape('rect')], ['Lingkaran', '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="14" fill="#F6DCE7" stroke="#49434C" stroke-width="2"/></svg>', () => N.jShape('circle')], ['Segitiga', '<svg viewBox="0 0 40 40"><path d="M20 6l15 27H5z" fill="#FFEBA8" stroke="#49434C" stroke-width="2" stroke-linejoin="round"/></svg>', () => N.jShape('tri')], ['Hati', '<svg viewBox="0 0 40 40"><path d="M20 34S6 25 6 14a7.5 7.5 0 0 1 14-3 7.5 7.5 0 0 1 14 3c0 11-14 20-14 20z" fill="#F4B3C8" stroke="#49434C" stroke-width="2"/></svg>', () => N.jShape('heart')], ['Bintang', '<svg viewBox="0 0 40 40"><path d="M20 4l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="#DDE9D5" stroke="#49434C" stroke-width="2" stroke-linejoin="round"/></svg>', () => N.jShape('star')]]));
  on('t-tape', 'onclick', () => N.jPalette('Selotip washi', TAPES.map((c, i) => ['Washi ' + (i + 1), `<svg viewBox="0 0 80 30"><rect x="3" y="6" width="74" height="18" fill="${c}" stroke="#fff" stroke-dasharray="4 3" stroke-width="1.5"/></svg>`, () => { const r = new fabric.Rect({ width: 240, height: 46, fill: c, opacity: .82, stroke: '#ffffff', strokeWidth: 2, strokeDashArray: [10, 7], angle: Math.round(Math.random() * 16 - 8) }); center(r); }])));
  on('t-bg', 'onclick', () => N.jPalette('Latar halaman', Object.entries(BGS).map(([k, [n, c]]) => [n, `<svg viewBox="0 0 40 52"><rect x="2" y="2" width="36" height="48" rx="4" fill="${c}" stroke="#D5BFA3" stroke-width="2"/>${k === 'dots' ? '<g fill="#cdbd9f"><circle cx="12" cy="14" r="1.6"/><circle cx="28" cy="14" r="1.6"/><circle cx="20" cy="26" r="1.6"/><circle cx="12" cy="38" r="1.6"/><circle cx="28" cy="38" r="1.6"/></g>' : k === 'grid' ? '<path d="M14 2v48M26 2v48M2 18h36M2 34h36" stroke="#cdbd9f" stroke-width="1"/>' : k === 'lines' ? '<path d="M6 14h28M6 24h28M6 34h28M6 44h28" stroke="#cdbd9f" stroke-width="1"/>' : ''}</svg>`, () => { N.jBg(k); N.jChanged(); }])));
  on('t-undo', 'onclick', () => J.hi > 0 && N.jRestore(J.hi - 1)); on('t-redo', 'onclick', () => J.hi < J.hist.length - 1 && N.jRestore(J.hi + 1));
  on('t-front', 'onclick', () => { const o = cv.getActiveObject(); if (o) { cv.bringForward(o); cv.fire('object:modified', { target: o }); } }); on('t-back', 'onclick', () => { const o = cv.getActiveObject(); if (o) { cv.sendBackwards(o); cv.fire('object:modified', { target: o }); } });
  on('t-del', 'onclick', () => N.jDeleteSel());
  document.onkeydown = e => { if (!J.cv || N.state.view !== 'journal') return; const o = J.cv.getActiveObject(); if ((e.key === 'Delete' || e.key === 'Backspace') && o && !(o.isEditing) && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); N.jDeleteSel(); } if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); e.shiftKey ? $('#t-redo').click() : $('#t-undo').click(); } };
};
N.jDeleteSel = () => { const cv = J.cv, sel = cv.getActiveObjects(); if (!sel.length) return N.toast('Pilih objek dulu.'); cv.discardActiveObject(); sel.forEach(o => cv.remove(o)); cv.requestRenderAll(); };
N.jShape = type => {
  const f = SHAPE_FILLS[J.shapeI++ % SHAPE_FILLS.length], base = { fill: f, stroke: '#49434C', strokeWidth: 3, strokeLineJoin: 'round' }; let o;
  if (type === 'rect') o = new fabric.Rect({ ...base, width: 240, height: 180, rx: 24, ry: 24 }); else if (type === 'circle') o = new fabric.Circle({ ...base, radius: 100 }); else if (type === 'tri') o = new fabric.Triangle({ ...base, width: 220, height: 190 });
  else if (type === 'heart') o = new fabric.Path('M100 190S10 130 10 70a45 45 0 0 1 90-20 45 45 0 0 1 90 20c0 60-90 120-90 120z', base);
  else o = new fabric.Polygon(Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 50 : 110; return { x: 110 + r * Math.cos(a), y: 110 + r * Math.sin(a) }; }), base);
  center(o);
};
N.jPalette = (title, items) => {
  N.modal(`<h2 class="display">${title}</h2><div class="palette">${items.map(([n, svg], i) => `<button data-i="${i}" title="${esc(n)}" aria-label="${esc(n)}">${svg.includes('<svg') ? svg.replace('<svg ', '<svg style="width:100%;height:100%" ') : svg}</button>`).join('')}</div><button class="btn ghost" data-act="closeM">Tutup</button>`, s => {
    $$('.palette button', s).forEach(b => b.onclick = () => { N.close(); items[+b.dataset.i][2](); });
  });
};

/* ---- ekspor ---- */
N.acts.jPng = async () => { await N.jSave(); J.cv.discardActiveObject(); J.cv.renderAll(); N.download(J.cv.toDataURL({ format: 'png', multiplier: 1.2 }), `jurnal-${J.entry.date}-hal${J.idx + 1}.png`); };
N.acts.jPdf = async () => {
  await N.jSave(); N.toast('Menyiapkan PDF…');
  const pages = (await N.list('journal-pages', 'entry_id=' + J.entry.id)).sort((a, b) => a.index - b.index), { jsPDF } = window.jspdf, pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  for (let i = 0; i < pages.length; i++) {
    const sc = new fabric.StaticCanvas(null, { width: PW, height: PH }); const d = JSON.parse(JSON.stringify(pages[i].canvas && pages[i].canvas.objects ? pages[i].canvas : { objects: [] }));
    await new Promise(res => sc.loadFromJSON(jIn(d), () => { const key = pages[i].background || 'cream', [, col] = BGS[key] || BGS.cream; if (['dots', 'grid', 'lines'].includes(key)) { const t = document.createElement('canvas'); t.width = t.height = 40; const c = t.getContext('2d'); c.fillStyle = col; c.fillRect(0, 0, 40, 40); c.fillStyle = c.strokeStyle = '#E3D6BD'; if (key === 'dots') { c.beginPath(); c.arc(20, 20, 2.2, 0, 7); c.fill(); } else if (key === 'grid') c.strokeRect(0, 0, 40, 40); else { c.beginPath(); c.moveTo(0, 39); c.lineTo(40, 39); c.stroke(); } sc.setBackgroundColor(new fabric.Pattern({ source: t, repeat: 'repeat' }), () => res()); } else sc.setBackgroundColor(col, () => res()); }));
    sc.renderAll(); if (i) pdf.addPage(); pdf.addImage(sc.toDataURL({ format: 'jpeg', quality: .92, multiplier: .9 }), 'JPEG', 0, 0, 210, 294); sc.dispose();
  }
  pdf.save(`jurnal-${J.entry.date}.pdf`);
};
