/* Target harian (hari ini & besok), tugas, dan review akhir hari. */
N.taskModal = (t = {}) => {
  const edit = !!t.id;
  N.modal(`<h2 class="display" style="margin-bottom:12px">${edit ? 'Ubah tugas' : 'Tugas baru'}</h2><form id="tf" class="formgrid">
    <label class="field full">Apa yang perlu dikerjakan?<input name="title" required maxlength="200" value="${esc(t.title || '')}"></label>
    <label class="field">Tanggal<input type="date" name="date" value="${t.date || ''}"></label><label class="field">Jam (opsional)<input type="time" name="time" value="${t.time || ''}"></label>
    <label class="field">Durasi (menit)<input type="number" name="minutes" min="5" max="720" step="5" value="${t.minutes || 60}"></label><label class="field">Tenggat<input type="date" name="deadline" value="${t.deadline || ''}"></label>
    <label class="field">Prioritas<select name="priority">${Object.entries(PRIO).map(([k, v]) => `<option value="${k}" ${(t.priority || 'normal') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="field">Jenis<select name="kind">${[['task', 'Tugas biasa'], ['assignment', 'PR / tugas sekolah'], ['study', 'Sesi belajar']].map(([k, v]) => `<option value="${k}" ${(t.kind || 'task') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="field full">Mata pelajaran (opsional)<input name="subject" value="${esc(t.subject || '')}"></label>
    <label class="field full">Catatan<textarea name="notes">${esc(t.notes || '')}</textarea></label>
    <div class="full row"><button class="btn" type="submit">Simpan</button><button class="btn ghost" type="button" data-act="closeM">Batal</button>${edit ? '<button class="btn danger right" type="button" id="tdel">Hapus</button>' : ''}</div></form>`, s => {
    $('#tf', s).onsubmit = async ev => {
      ev.preventDefault(); const f = N.formData(ev.target);
      const body = { title: f.title, date: f.date || null, time: f.time || null, minutes: +f.minutes || 60, deadline: f.deadline || null, priority: f.priority, kind: f.kind, subject: f.subject, notes: f.notes };
      if (body.time && !body.date) return N.toast('Isi tanggal kalau memakai jam.', { err: true });
      if (body.date && body.time && !(await N.checkConflict(body.date, body.time, body.minutes, t.id))) return;
      try { edit ? await N.patch('/tasks/' + t.id, body) : await N.post('/tasks', body); N.close(); N.toast('Tugas tersimpan ♡'); N.refresh(); N.syncNotifications(); N.assistRefresh(); } catch (x) { N.fail(x); }
    };
    const del = $('#tdel', s); if (del) del.onclick = async () => { if (await N.confirm('Hapus tugas ini?')) { await N.del('/tasks/' + t.id); N.toast('Tugas dihapus'); N.refresh(); N.syncNotifications(); } };
  });
};
N.goalModal = (g = {}) => {
  const edit = !!g.id;
  N.modal(`<h2 class="display" style="margin-bottom:12px">${edit ? 'Ubah target' : 'Target baru'}</h2><form id="gf" class="formgrid">
    <label class="field full">Targetnya apa?<input name="title" required maxlength="200" value="${esc(g.title || '')}"></label>
    <label class="field">Untuk tanggal<input type="date" name="date" required value="${g.date || today()}"></label><label class="field">Selesai sebelum jam<input type="time" name="deadline_time" value="${g.deadline_time || ''}"></label>
    <label class="field">Prioritas<select name="priority">${Object.entries(PRIO).map(([k, v]) => `<option value="${k}" ${(g.priority || 'normal') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="field">Progres: <output id="po">${g.progress || 0}</output>%<input type="range" name="progress" min="0" max="100" step="5" value="${g.progress || 0}" oninput="po.value=this.value"></label>
    <label class="field full">Catatan<textarea name="notes">${esc(g.notes || '')}</textarea></label>
    <div class="full row"><button class="btn" type="submit">Simpan</button><button class="btn ghost" type="button" data-act="closeM">Batal</button>${edit ? '<button class="btn danger right" type="button" id="gdel">Hapus</button>' : ''}</div></form>`, s => {
    $('#gf', s).onsubmit = async ev => {
      ev.preventDefault(); const f = N.formData(ev.target);
      const body = { title: f.title, date: f.date, deadline_time: f.deadline_time || null, priority: f.priority, progress: +f.progress, done: +f.progress >= 100 ? true : !!g.done, notes: f.notes };
      try { edit ? await N.patch('/goals/' + g.id, body) : await N.post('/goals', body); N.close(); N.toast('Target tersimpan ♡'); N.refresh(); N.syncNotifications(); } catch (x) { N.fail(x); }
    };
    const del = $('#gdel', s); if (del) del.onclick = async () => { if (await N.confirm('Hapus target ini?')) { await N.del('/goals/' + g.id); N.refresh(); N.syncNotifications(); } };
  });
};
N.acts.gAdd = el => N.goalModal({ date: el.dataset.d || today() });
N.acts.gEdit = async el => N.goalModal(await N.get('/goals/' + el.dataset.id));

N.views.goals = {
  async render(el) {
    const t = today(), tm = addDays(t, 1);
    const [goals, tasks, rec] = await Promise.all([N.list('goals'), N.list('tasks'), N.get('/recap?date=' + t)]);
    const gt = goals.filter(g => g.date === t), gm = goals.filter(g => g.date === tm);
    const tt = tasks.filter(x => x.date === t), tn = tasks.filter(x => x.date === tm);
    const open = gt.filter(g => !g.done), openT = tt.filter(x => !x.done), done = gt.length - open.length;
    const col = (title, day, gl, tl, cls) => `<div class="card ${cls}"><h2 class="display">${title}</h2><p class="tiny muted" style="margin:-6px 0 8px">${fmtDate(day)}</p>
      <h3>Target</h3>${gl.length ? gl.map(g => N.goalItem(g)).join('') : '<div class="empty">Belum ada target.</div>'}
      <h3 style="margin-top:12px">Tugas</h3>${tl.length ? tl.map(x => `<div class="item ${x.done ? 'done' : ''}"><button class="cb" role="checkbox" aria-checked="${x.done}" data-act="tkDone" data-id="${x.id}" data-v="${!x.done}" aria-label="Selesai">${x.done ? ico('check') : ''}</button><div class="grow"><div class="t">${esc(x.title)}</div><div class="tiny muted">${x.time || 'tanpa jam'}${x.deadline ? ' · tenggat ' + fmtShort(x.deadline) : ''}</div></div><button class="btn sm ghost" data-act="tkEdit" data-id="${x.id}">Ubah</button></div>`).join('') : '<div class="empty">Belum ada tugas.</div>'}
      <div class="row" style="margin-top:10px"><button class="btn sm" data-act="gAdd" data-d="${day}">${ico('plus')}Target</button><button class="btn sm pink" data-act="tkAdd" data-d="${day}">${ico('plus')}Tugas</button></div></div>`;
    el.innerHTML = `<div class="stack"><div class="row"><h1 class="display grow">Target harian</h1></div>
      <div class="grid g2">${col('Hari ini', t, gt, tt, 'lav')}${col('Besok', tm, gm, tn, 'sage')}</div>
      <div class="card butter"><span class="tape"></span><div class="row" style="align-items:flex-start;gap:16px"><div style="width:90px;flex:none">${noviHTML(N.mood(done, gt.length), { item: null })}</div><div class="grow">
        <h2 class="display">Review akhir hari</h2>
        <p class="muted">Target selesai <b>${done}/${gt.length}</b> · tugas selesai <b>${rec.tasks_done.length}/${rec.tasks_done.length + rec.tasks_open.length}</b> · pengeluaran <b>${rp(rec.expense_total)}</b> · belajar <b>${rec.study_minutes} menit</b> · jurnal <b>${rec.journal_written ? 'sudah' : 'belum'}</b></p>
        ${open.length || openT.length ? `<p class="small" style="margin-top:8px">Belum selesai: ${[...open.map(g => g.title), ...openT.map(x => x.title)].map(esc).join(', ')}. Tidak apa-apa, kamu sudah berusaha ♡</p>` : gt.length || tt.length ? '<p class="small" style="margin-top:8px">Semuanya selesai. Kamu hebat hari ini!</p>' : '<p class="small" style="margin-top:8px">Belum ada target atau tugas yang tercatat hari ini.</p>'}
        <div class="row wrap" style="margin-top:12px">${open.length || openT.length ? `<button class="btn" data-act="moveOpen">Pindahkan yang belum selesai ke besok</button>` : ''}<button class="btn pink" data-act="say" data-t="Susun jadwal besok yang realistis dan tidak terlalu padat, tolong cek jadwal dan tugasku dulu.">Minta NOVI susun besok</button><button class="btn sage" data-act="qJournal">${ico('pencil')}Tulis jurnal</button></div></div></div></div></div>`;
  },
};
N.acts.moveOpen = async () => {
  const t = today(), tm = addDays(t, 1);
  const [goals, tasks] = await Promise.all([N.list('goals', 'date=' + t), N.list('tasks', 'date=' + t)]);
  const gs = goals.filter(g => !g.done), ts = tasks.filter(x => !x.done);
  for (const g of gs) await N.patch('/goals/' + g.id, { date: tm });
  for (const x of ts) await N.patch('/tasks/' + x.id, { date: tm, time: null });
  N.toast(`${gs.length + ts.length} item dipindah ke besok`, { undo: async () => { for (const g of gs) await N.patch('/goals/' + g.id, { date: t }); for (const x of ts) await N.patch('/tasks/' + x.id, { date: t, time: x.time }); N.refresh(); } });
  N.refresh(); N.syncNotifications();
};
