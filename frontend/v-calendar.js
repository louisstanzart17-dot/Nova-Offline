/* Kalender: bulan/minggu/hari. Penyorotan tanggal sepenuhnya dari data server (/api/calendar). */
const DOW = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const mondayOf = s => { const d = parse(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); };
N.cal = { mode: 'month', cursor: today(), sel: today(), data: {} };

N.checkConflict = async (date, start, minutes, excludeId) => {
  if (!start) return true;
  const r = await N.get(`/conflicts?date=${date}&start=${start}&minutes=${minutes}${excludeId ? '&exclude_id=' + excludeId : ''}`);
  if (!r.conflicts.length) return true;
  return N.confirm('Bentrok dengan ' + r.conflicts.map(c => `${c.title} (${c.start}–${c.end})`).join(', ') + '. Tetap simpan?', 'Tetap simpan');
};

N.views.calendar = {
  async render(el, params) {
    const c = N.cal; if (params.date) { c.cursor = params.date; c.sel = params.date; if (params.mode) c.mode = params.mode; N.state.params = {}; }
    let start, end;
    if (c.mode === 'month') { const f = parse(c.cursor); f.setDate(1); start = mondayOf(ymd(f)); const l = new Date(f.getFullYear(), f.getMonth() + 1, 0); end = addDays(mondayOf(ymd(l)), 6); }
    else if (c.mode === 'week') { start = mondayOf(c.cursor); end = addDays(start, 6); } else { start = end = c.cursor; }
    c.data = (await N.get(`/calendar?start=${start}&end=${end}`)).days;
    const cur = parse(c.cursor);
    const title = c.mode === 'month' ? `${MON[cur.getMonth()]} ${cur.getFullYear()}` : c.mode === 'week' ? `${fmtShort(start)} – ${fmtShort(end)} ${parse(end).getFullYear()}` : fmtDate(c.cursor);
    let body = '';
    if (c.mode === 'month') {
      const cells = []; for (let d = start; d <= end; d = addDays(d, 1)) cells.push(d);
      body = `<div class="cal-grid">${DOW.map(d => `<div class="cal-dow">${d}</div>`).join('')}${cells.map(d => N.cell(d, parse(d).getMonth() !== cur.getMonth())).join('')}</div>`;
    } else if (c.mode === 'week') {
      body = `<div class="week">${Array.from({ length: 7 }, (_, i) => N.cell(addDays(start, i), false, true)).join('')}</div>`;
    } else body = `<div class="card">${N.dayItems(c.cursor, c.data[c.cursor], true)}</div>`;
    el.innerHTML = `<div class="stack"><div class="cal-head"><h1 class="display grow">${title}</h1>
      <div class="seg" role="group">${['month', 'week', 'day'].map(m => `<button aria-pressed="${c.mode === m}" data-act="calMode" data-m="${m}">${{ month: 'Bulan', week: 'Minggu', day: 'Hari' }[m]}</button>`).join('')}</div>
      <button class="btn icon ghost" data-act="calNav" data-n="-1" aria-label="Sebelumnya">${ico('left')}</button><button class="btn sm ghost" data-act="calNav" data-n="0">Hari ini</button><button class="btn icon ghost" data-act="calNav" data-n="1" aria-label="Berikutnya">${ico('right')}</button>
      <button class="btn" data-act="evAdd">${ico('plus')}Kegiatan</button></div>
      <div class="legend">${Object.entries(CATS).map(([k, v]) => `<span class="row" style="gap:5px"><span class="dot c c-${k}"></span>${v}</span>`).join('')}<span class="row" style="gap:5px"><span class="dot" style="background:var(--sage-d)"></span>Jurnal</span></div>
      <div class="cal-layout"><div>${body}</div><div class="card" id="daypanel">${N.dayPanel()}</div></div></div>`;
  },
};
N.cell = (d, out, tall) => {
  const s = N.cal.data[d], c = N.cal;
  const chips = []; let count = 0;
  if (s) {
    s.events.forEach(e => chips.push(N.catChip(e))); s.exams.forEach(x => chips.push(`<span class="chip c-exam">Ujian ${esc(x)}</span>`));
    s.deadlines.forEach(x => chips.push(`<span class="chip c-deadline">${esc(x.title)}</span>`));
    s.tasks.forEach(t => chips.push(`<span class="chip c-personal">${esc(t.time ? t.time + ' ' : '')}${esc(t.title)}</span>`));
    count = s.events.length + s.tasks.length + s.deadlines.length + s.goals.length + s.exams.length;
  }
  const max = tall ? 8 : 2;
  const dots = s ? [...new Set([...s.events.map(e => e.category), ...(s.exams.length ? ['exam'] : []), ...(s.deadlines.length ? ['deadline'] : []), ...(s.tasks.length ? ['personal'] : [])])] : [];
  return `<button class="cell ${out ? 'out' : ''} ${d === today() ? 'today' : ''} ${d === c.sel ? 'sel' : ''}" data-act="calSel" data-d="${d}" aria-label="${fmtDate(d)}, ${count} item"><span class="n">${tall ? WD[parse(d).getDay()] + ' ' : ''}${parse(d).getDate()}</span>${chips.slice(0, max).join('')}${chips.length > max ? `<span class="more">+${chips.length - max} lagi</span>` : ''}${dots.length ? `<span class="row" style="gap:3px;margin-top:auto">${dots.map(k => `<span class="dot c c-${k}" style="width:7px;height:7px"></span>`).join('')}</span>` : ''}${count > 1 ? `<span class="badge">${count}</span>` : ''}${s && s.journal ? '<span class="jdot" title="Ada jurnal"></span>' : ''}</button>`;
};
N.dayPanel = () => {
  const d = N.cal.sel, s = N.cal.data[d], goals = s ? s.goals : [];
  return `<h2 class="display">${fmtDate(d)}</h2><div style="margin:8px 0 12px" class="row wrap"><button class="btn sm" data-act="evAdd" data-d="${d}">Kegiatan</button><button class="btn sm pink" data-act="tkAdd" data-d="${d}">Tugas</button><button class="btn sm butter" data-act="gAdd" data-d="${d}">Target</button><button class="btn sm sage" data-act="openJ" data-d="${d}">${s && s.journal ? 'Buka jurnal' : 'Tulis jurnal'}</button></div>
    ${N.dayItems(d, s, true)}${goals.length ? `<h3 style="margin:12px 0 4px">Target</h3>${goals.map(g => N.goalItem(g)).join('')}` : ''}`;
};
N.acts.calMode = el => { N.cal.mode = el.dataset.m; N.render(); };
N.acts.calNav = el => {
  const c = N.cal, n = +el.dataset.n; if (n === 0) { c.cursor = today(); c.sel = today(); return N.render(); }
  const d = parse(c.cursor);
  if (c.mode === 'month') { d.setDate(1); d.setMonth(d.getMonth() + n); } else d.setDate(d.getDate() + n * (c.mode === 'week' ? 7 : 1));
  c.cursor = ymd(d); if (c.mode === 'day') c.sel = c.cursor; N.render();
};
N.acts.calSel = el => { N.cal.sel = el.dataset.d; if (N.cal.mode === 'day') N.cal.cursor = el.dataset.d; $$('.cell').forEach(c => c.classList.toggle('sel', c.dataset.d === N.cal.sel)); $('#daypanel').innerHTML = N.dayPanel(); };
N.acts.tkAdd = el => N.taskModal({ date: el.dataset.d });
N.acts.evAdd = el => N.eventModal({ date: el.dataset.d || N.cal.sel });
N.acts.evEdit = async el => { const e = await N.get('/events/' + el.dataset.id); N.eventModal(e, el.dataset.day); };
N.acts.tkEdit = async el => N.taskModal(await N.get('/tasks/' + el.dataset.id));

N.eventModal = (e, occDay) => {
  const edit = !!e.id, rec = e.recurrence || {}, days = rec.days && rec.days.length ? rec.days : [];
  N.modal(`<h2 class="display" style="margin-bottom:12px">${edit ? 'Ubah kegiatan' : 'Kegiatan baru'}</h2><form id="ef" class="formgrid">
    <label class="field full">Judul<input name="title" required maxlength="200" value="${esc(e.title || '')}"></label>
    <label class="field">Tanggal<input type="date" name="date" required value="${e.date || today()}"></label>
    <label class="field">Sampai tanggal (opsional)<input type="date" name="end_date" value="${e.end_date || ''}"></label>
    <label class="field">Mulai<input type="time" name="start" value="${e.start || ''}"></label><label class="field">Selesai<input type="time" name="end" value="${e.end || ''}"></label>
    <label class="field">Jenis<select name="category">${Object.entries(CATS).map(([k, v]) => `<option value="${k}" ${(e.category || 'personal') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="field">Lokasi<input name="location" value="${esc(e.location || '')}"></label>
    <label class="field">Berulang<select name="freq" id="freq"><option value="">Tidak</option>${['daily:Harian', 'weekly:Mingguan', 'monthly:Bulanan'].map(x => { const [k, v] = x.split(':'); return `<option value="${k}" ${rec.freq === k ? 'selected' : ''}>${v}</option>`; }).join('')}</select></label>
    <label class="field">Berulang sampai<input type="date" name="until" value="${rec.until || ''}"></label>
    <div class="field full" id="wdbox">Hari (untuk mingguan)<div class="row wrap">${DOW.map((d, i) => `<label class="chk"><input type="checkbox" name="wd${i}" ${days.includes(i) ? 'checked' : ''}>${d}</label>`).join('')}</div></div>
    <label class="field full">Catatan<textarea name="notes">${esc(e.notes || '')}</textarea></label>
    <div class="full row"><button class="btn" type="submit">Simpan</button><button class="btn ghost" type="button" data-act="closeM">Batal</button>${edit ? '<button class="btn danger right" type="button" id="evdel">Hapus</button>' : ''}</div></form>`, s => {
    const fq = $('#freq', s), box = $('#wdbox', s); const upd = () => box.style.display = fq.value === 'weekly' ? '' : 'none'; fq.onchange = upd; upd();
    $('#ef', s).onsubmit = async ev => {
      ev.preventDefault(); const f = N.formData(ev.target);
      if (f.end && f.start && f.end <= f.start) return N.toast('Jam selesai harus setelah jam mulai.', { err: true });
      const body = { title: f.title, date: f.date, end_date: f.end_date || null, start: f.start || null, end: f.end || null, category: f.category, location: f.location, notes: f.notes, recurrence: f.freq ? { freq: f.freq, interval: 1, days: f.freq === 'weekly' ? DOW.map((_, i) => i).filter(i => f['wd' + i]) : [], until: f.until || null } : null };
      if (body.recurrence && body.recurrence.freq === 'weekly' && !body.recurrence.days.length) body.recurrence.days = [(parse(f.date).getDay() + 6) % 7];
      const mins = f.start && f.end ? (+f.end.slice(0, 2) * 60 + +f.end.slice(3)) - (+f.start.slice(0, 2) * 60 + +f.start.slice(3)) : 60;
      if (f.start && !(await N.checkConflict(f.date, f.start, mins, e.id))) return;
      try { edit ? await N.patch('/events/' + e.id, body) : await N.post('/events', body); N.close(); N.toast('Kegiatan tersimpan ♡'); N.refresh(); N.syncNotifications(); } catch (x) { N.fail(x); }
    };
    const del = $('#evdel', s);
    if (del) del.onclick = async () => {
      if (e.recurrence && occDay) {
        N.modal(`<h2 class="display">Hapus kegiatan berulang</h2><div class="stack" style="margin-top:12px"><button class="btn" id="d1">Hanya tanggal ${fmtShort(occDay)}</button><button class="btn danger" id="d2">Seluruh seri</button><button class="btn ghost" data-act="closeM">Batal</button></div>`, m => {
          $('#d1', m).onclick = async () => { await N.patch('/events/' + e.id, { exceptions: [...(e.exceptions || []), occDay] }); N.close(); N.refresh(); N.syncNotifications(); };
          $('#d2', m).onclick = async () => { await N.del('/events/' + e.id); N.close(); N.refresh(); N.syncNotifications(); };
        });
      } else if (await N.confirm('Hapus kegiatan ini?')) { await N.del('/events/' + e.id); N.toast('Kegiatan dihapus'); N.refresh(); N.syncNotifications(); }
    };
  });
};
N.acts.closeM = () => N.close();
