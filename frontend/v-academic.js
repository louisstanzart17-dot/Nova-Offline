/* Mode akademik XII-4 SB. Hanya data yang kamu isi; jadwal ujian per mapel harus diverifikasi sendiri. */
N.views.academic = {
  async render(el) {
    const [ov, sess, prof] = await Promise.all([N.get('/academic/overview'), N.list('study-sessions'), N.get('/profile')]);
    const ep = ov.exam_period, ne = ov.next_exam, byDay = {};
    sess.forEach(s => byDay[s.date] = (byDay[s.date] || 0) + s.minutes);
    const timer = JSON.parse(localStorage.getItem('nova-timer') || 'null');
    const subjNames = [...new Set([...ov.subjects.map(s => s.name), ...ov.exams.map(e => e.subject)])];
    el.innerHTML = `<div class="stack"><div class="row wrap"><div class="grow"><h1 class="display">Akademik</h1><p class="muted small">${esc(ov.school)} · Kelas ${esc(ov.group)}</p></div></div>
    <div class="grid g3">
      <div class="card pink" style="text-align:center"><span class="tape"></span><p class="eyebrow">Periode ujian ${fmtShort(ep.start)} – ${fmtShort(ep.end)} ${ep.end.slice(0, 4)}</p>
        <div class="countdown" style="margin:8px 0">${ep.phase === 'before' ? ep.days_to_start : ep.phase === 'during' ? '♡' : '✓'}</div><p><b>${esc(ep.label)}</b></p>
        ${ne ? `<p class="small muted" style="margin-top:6px">Berikutnya: ${esc(ne.subject)}, ${fmtShort(ne.date)}${ne.start ? ' ' + ne.start : ''}</p>` : ''}</div>
      <div class="card"><h2 class="display">Waktu belajar</h2><div id="timerbox"></div></div>
      <div class="card dream"><h2 class="display">Kampus impian</h2><div class="campus-wrap">${campusSVG().replace('<svg', '<svg class="campus"')}</div>
        <label class="field" style="margin-top:8px">Program / jurusan impianku<input id="dream" maxlength="80" value="${esc(prof.dream_program || '')}" placeholder="mis. Akuntansi"></label><p class="tiny muted" style="margin-top:4px">Tema "Dream University" hanya inspirasi dengan ilustrasi buatan sendiri, tanpa afiliasi resmi dengan kampus mana pun.</p></div></div>
    <div class="card"><div class="row wrap between"><h2 class="display">Jadwal ujian kelas ${esc(ov.group)}</h2><div class="row"><button class="btn sm" data-act="exAdd">${ico('plus')}Tambah</button><button class="btn sm ghost" data-act="exBulk">Tempel daftar</button></div></div>
      ${ov.exams.length ? `<table><thead><tr><th>Tanggal</th><th>Jam</th><th>Mata pelajaran</th><th>Ruang</th><th>Verifikasi</th><th></th></tr></thead><tbody>${ov.exams.map(e => `<tr><td>${fmtShort(e.date)}</td><td>${e.start ? e.start + (e.end ? '–' + e.end : '') : '-'}</td><td><b>${esc(e.subject)}</b></td><td>${esc(e.room || '-')}</td><td><label class="chk"><input type="checkbox" data-act="exVer" data-id="${e.id}" ${e.verified ? 'checked' : ''}><span class="tiny">${e.verified ? 'sudah' : 'belum'}</span></label></td><td><button class="btn sm ghost" data-act="exEdit" data-id="${e.id}">Ubah</button></td></tr>`).join('')}</tbody></table>` : `<div class="empty" style="margin-top:8px">Jadwal ujian per mata pelajaran belum diisi.<br>Aku tidak menebak jadwalnya. Salin dari jadwal resmi <b>khusus kelas XII-4 SB</b> (bukan XII AB), lalu isi lewat "Tempel daftar" atau "Tambah".</div>`}
      ${ov.exams.some(e => !e.verified) ? '<p class="tiny muted" style="margin-top:8px">Centang "verifikasi" setelah kamu mencocokkannya dengan jadwal resmi sekolah. Pengingat tetap menandai yang belum terverifikasi.</p>' : ''}</div>
    <div class="grid g2"><div class="card sage"><div class="row between"><h2 class="display">Progres mata pelajaran</h2><button class="btn sm" data-act="sbAdd">${ico('plus')}Mapel</button></div>
      ${ov.subjects.length ? ov.subjects.map(s => `<div style="margin:10px 0"><div class="row between small"><b>${esc(s.name)}</b><span>${s.progress}%</span></div><input type="range" min="0" max="100" step="5" value="${s.progress}" data-act="sbProg" data-id="${s.id}" style="width:100%;accent-color:var(--sage-d)" aria-label="Progres ${esc(s.name)}"><div class="row small"><button class="btn sm ghost" data-act="sbDel" data-id="${s.id}">Hapus</button></div></div>`).join('') : '<div class="empty">Tambahkan mata pelajaran, lalu geser progres belajarmu.</div>'}</div>
      <div class="card lav"><div class="row between"><h2 class="display">Tugas sekolah</h2><button class="btn sm" data-act="asAdd">${ico('plus')}PR</button></div>${ov.assignments.length ? ov.assignments.sort((a, b) => (a.deadline || '9').localeCompare(b.deadline || '9')).map(t => `<div class="item ${t.done ? 'done' : ''}"><button class="cb" role="checkbox" aria-checked="${t.done}" data-act="tkDone" data-id="${t.id}" data-v="${!t.done}" aria-label="Selesai">${t.done ? ico('check') : ''}</button><div class="grow"><div class="t">${esc(t.title)}</div><div class="tiny muted">${esc(t.subject || '')}${t.deadline ? ' · tenggat ' + fmtShort(t.deadline) : ''}</div></div><button class="btn sm ghost" data-act="tkEdit" data-id="${t.id}">Ubah</button></div>`).join('') : '<div class="empty">Belum ada tugas sekolah.</div>'}</div></div>
    <div class="grid g2"><div class="card butter"><div class="row between"><h2 class="display">Rencana belajar & revisi</h2><button class="btn sm" data-act="plan">${ico('plus')}Susun rencana</button></div>${ov.revision.length ? ov.revision.sort((a, b) => ((a.date || '9') + (a.time || '')).localeCompare((b.date || '9') + (b.time || ''))).slice(0, 8).map(t => `<div class="item"><button class="cb" role="checkbox" aria-checked="false" data-act="tkDone" data-id="${t.id}" data-v="true" aria-label="Selesai"></button><div class="grow"><div class="t">${esc(t.title)}</div><div class="tiny muted">${t.date ? fmtShort(t.date) : ''} ${t.time || ''} · ${t.minutes} mnt</div></div><button class="btn sm ghost" data-act="tkEdit" data-id="${t.id}">Ubah</button></div>`).join('') : '<div class="empty">Belum ada sesi belajar terjadwal. Pengingat revisi muncul dari sesi yang kamu buat.</div>'}</div>
      <div class="card"><h2 class="display">Bimbel 14 hari ke depan</h2>${ov.tutoring.length ? ov.tutoring.map(o => `<div class="item"><span class="dot c c-tutoring"></span><div class="grow"><div class="t">${fmtDate(o.occ_date)}</div><div class="tiny muted">${o.start}–${o.end}</div></div></div>`).join('') : '<div class="empty">Tidak ada jadwal bimbel.</div>'}</div></div>
    <div class="card"><h2 class="display">Statistik belajar</h2>${sess.length ? `<div class="grid g2"><div class="chartbox"><canvas id="ac1"></canvas></div><div class="chartbox"><canvas id="ac2"></canvas></div></div>` : '<div class="empty">Mulai timer belajar di atas, dan statistiknya muncul di sini.</div>'}</div></div>`;
    N.timerUI(subjNames, timer); $('#dream', el).onchange = e => N.put('/profile', { ...prof, dream_program: e.target.value }).then(() => N.toast('Tersimpan ♡')).catch(N.fail);
    $$('input[data-act=sbProg]', el).forEach(i => i.onchange = () => N.patch('/subjects/' + i.dataset.id, { progress: +i.value }).then(N.refresh).catch(N.fail));
    $$('input[data-act=exVer]', el).forEach(i => i.onchange = () => N.patch('/examinations/' + i.dataset.id, { verified: i.checked }).then(() => { N.refresh(); N.syncNotifications(); }).catch(N.fail));
    if (sess.length) {
      const days = Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6)); const sub = Object.entries(ov.study_minutes_by_subject);
      N.chart($('#ac1', el), { type: 'bar', data: { labels: days.map(d => WD[parse(d).getDay()]), datasets: [{ label: 'Menit belajar', data: days.map(d => byDay[d] || 0), backgroundColor: '#B7A0EE', borderRadius: 6 }] }, options: { maintainAspectRatio: false, plugins: { title: { display: true, text: '7 hari terakhir' }, legend: { display: false } } } });
      N.chart($('#ac2', el), { type: 'doughnut', data: { labels: sub.map(x => x[0]), datasets: [{ data: sub.map(x => x[1]), backgroundColor: N.COLORS, borderColor: '#fff', borderWidth: 2 }] }, options: { maintainAspectRatio: false, plugins: { title: { display: true, text: 'Menit per mata pelajaran' }, legend: { position: 'right' } } } });
    }
  },
};
N.timerUI = (subjects, timer) => {
  const box = $('#timerbox'); if (!box) return; clearInterval(N._tt);
  if (timer) {
    const upd = () => { const m = Math.floor((Date.now() - timer.start) / 60000), s = Math.floor((Date.now() - timer.start) / 1000) % 60; const o = $('#tclock'); if (o) o.textContent = `${pad(m)}:${pad(s)}`; };
    box.innerHTML = `<div class="stat" id="tclock">00:00</div><p class="small muted">Sedang belajar: <b>${esc(timer.subject || 'Umum')}</b></p><button class="btn pink" style="margin-top:8px" data-act="tStop">${ico('pause')}Selesai & simpan</button>`; upd(); N._tt = setInterval(upd, 1000);
  } else box.innerHTML = `<label class="field">Mata pelajaran<input id="tsub" list="subjl" placeholder="mis. Akuntansi"><datalist id="subjl">${subjects.map(s => `<option value="${esc(s)}">`).join('')}</datalist></label><button class="btn" style="margin-top:10px" data-act="tStart">${ico('play')}Mulai belajar</button><p class="tiny muted" style="margin-top:6px">Minimal 1 menit baru disimpan.</p>`;
};
N.acts.tStart = () => { localStorage.setItem('nova-timer', JSON.stringify({ start: Date.now(), subject: $('#tsub').value.trim() })); N.render(); };
N.acts.tStop = async () => {
  const t = JSON.parse(localStorage.getItem('nova-timer') || 'null'); if (!t) return; clearInterval(N._tt); localStorage.removeItem('nova-timer');
  const min = Math.round((Date.now() - t.start) / 60000); if (min < 1) { N.toast('Kurang dari 1 menit, tidak disimpan.'); return N.render(); }
  await N.post('/study-sessions', { subject: t.subject, date: today(), minutes: Math.min(min, 720) }); N.toast(`${min} menit belajar tersimpan. Hebat! ♡`); N.render();
};
const examModal = (e = {}) => {
  const edit = !!e.id;
  N.modal(`<h2 class="display" style="margin-bottom:12px">${edit ? 'Ubah' : 'Tambah'} jadwal ujian</h2><form id="xf2" class="formgrid"><label class="field full">Mata pelajaran<input name="subject" required value="${esc(e.subject || '')}"></label>
    <label class="field">Tanggal<input type="date" name="date" required value="${e.date || '2026-11-30'}"></label><label class="field">Ruang<input name="room" value="${esc(e.room || '')}"></label>
    <label class="field">Mulai<input type="time" name="start" value="${e.start || ''}"></label><label class="field">Selesai<input type="time" name="end" value="${e.end || ''}"></label>
    <label class="chk full"><input type="checkbox" name="verified" ${e.verified ? 'checked' : ''}>Sudah kucocokkan dengan jadwal resmi kelas XII-4 SB</label>
    <div class="full row"><button class="btn" type="submit">Simpan</button><button class="btn ghost" type="button" data-act="closeM">Batal</button>${edit ? '<button class="btn danger right" type="button" id="xdel2">Hapus</button>' : ''}</div></form>`, s => {
    $('#xf2', s).onsubmit = async ev => { ev.preventDefault(); const f = N.formData(ev.target); const b = { subject: f.subject, date: f.date, start: f.start || null, end: f.end || null, room: f.room, verified: f.verified }; try { edit ? await N.patch('/examinations/' + e.id, b) : await N.post('/examinations', b); N.close(); N.refresh(); N.syncNotifications(); } catch (x) { N.fail(x); } };
    const d = $('#xdel2', s); if (d) d.onclick = async () => { if (await N.confirm('Hapus jadwal ujian ini?')) { await N.del('/examinations/' + e.id); N.refresh(); N.syncNotifications(); } };
  });
};
N.acts.exAdd = () => examModal(); N.acts.exEdit = async el => examModal(await N.get('/examinations/' + el.dataset.id));
N.acts.exBulk = () => N.modal(`<h2 class="display">Tempel daftar ujian</h2><p class="small muted" style="margin:6px 0 10px">Satu baris satu ujian, format: <code>2026-11-30 08:00-09:30 Akuntansi</code> (jam boleh dihilangkan). Pastikan ini jadwal <b>XII-4 SB</b>. Semua masuk sebagai "belum terverifikasi".</p><form id="bk" class="stack"><textarea class="inp" name="t" rows="8" required placeholder="2026-11-30 08:00-09:30 Akuntansi"></textarea><div class="row"><button class="btn" type="submit">Impor</button><button class="btn ghost" type="button" data-act="closeM">Batal</button></div><p id="bkerr" class="small" style="color:var(--red-d)"></p></form>`, s => {
  $('#bk', s).onsubmit = async ev => {
    ev.preventDefault(); const lines = N.formData(ev.target).t.split('\n').map(x => x.trim()).filter(Boolean), bad = [], ok = [];
    lines.forEach(l => { const m = l.match(/^(\d{4}-\d{2}-\d{2})\s+(?:(\d{2}:\d{2})(?:\s*[-–]\s*(\d{2}:\d{2}))?\s+)?(.+)$/); m ? ok.push({ date: m[1], start: m[2] || null, end: m[3] || null, subject: m[4].trim(), verified: false }) : bad.push(l); });
    if (bad.length) return $('#bkerr', s).textContent = 'Format tidak dikenali di baris: ' + bad.slice(0, 3).join(' | ');
    for (const b of ok) await N.post('/examinations', b); N.close(); N.toast(`${ok.length} jadwal ujian diimpor`); N.refresh(); N.syncNotifications();
  };
});
N.acts.sbAdd = () => N.modal(`<h2 class="display">Mata pelajaran baru</h2><form id="sbf" class="stack" style="margin-top:10px"><label class="field">Nama<input name="name" required maxlength="80"></label><div class="row"><button class="btn" type="submit">Tambah</button><button class="btn ghost" type="button" data-act="closeM">Batal</button></div></form>`, s => { $('#sbf', s).onsubmit = async ev => { ev.preventDefault(); await N.post('/subjects', { name: N.formData(ev.target).name, group: 'XII SB' }); N.close(); N.refresh(); }; });
N.acts.sbDel = async el => { if (await N.confirm('Hapus mata pelajaran ini?')) { await N.del('/subjects/' + el.dataset.id); N.refresh(); } };
N.acts.asAdd = () => N.taskModal({ kind: 'assignment', date: today() });
N.acts.plan = () => N.modal(`<h2 class="display">Susun rencana belajar</h2><p class="small muted" style="margin:6px 0 10px">Sesi maksimal 90 menit, ada jeda, tidak menabrak jadwalmu, dan tidak lebih dari 3 jam per hari.</p><form id="pf" class="formgrid"><label class="field full">Mata pelajaran<input name="subject" required></label>
  <label class="field">Total waktu (menit)<input type="number" name="total" min="15" max="3000" step="15" value="180" required></label><label class="field">Mulai jam<input type="time" name="start" value="16:00"></label>
  <label class="field">Dari tanggal<input type="date" name="from" value="${addDays(today(), 1)}"></label><label class="field">Sampai tanggal<input type="date" name="to" value="${addDays(today(), 7)}"></label>
  <div class="full row"><button class="btn" type="submit">Lihat usulan</button><button class="btn ghost" type="button" data-act="closeM">Batal</button></div></form><div id="pres" style="margin-top:12px"></div>`, s => {
  $('#pf', s).onsubmit = async ev => {
    ev.preventDefault(); const f = N.formData(ev.target), body = { subject: f.subject, total_minutes: +f.total, date_from: f.from, date_to: f.to, preferred_start: f.start || '16:00' };
    try {
      const r = await N.post('/study-plan', body);
      $('#pres', s).innerHTML = `<div class="card sage"><b>Usulan (${r.total_planned} menit, belum disimpan)</b>${r.sessions.map(x => `<div class="item"><div class="grow"><div class="t">${fmtDate(x.date)}</div><div class="tiny muted">${x.time} · ${x.minutes} menit</div></div></div>`).join('')}${r.unplaced_minutes ? `<p class="small" style="margin-top:6px">${r.unplaced_minutes} menit belum muat. Perluas tanggalnya kalau mau.</p>` : ''}<button class="btn sage" style="margin-top:10px" id="psave">Simpan rencana ini</button></div>`;
      $('#psave', s).onclick = async () => { await N.post('/study-plan', { ...body, confirmed: true }); N.close(); N.toast('Rencana belajar tersimpan ♡'); N.refresh(); N.syncNotifications(); };
    } catch (x) { $('#pres', s).innerHTML = `<p class="small" style="color:var(--red-d)">${esc(x.message)}</p>`; }
  };
});
