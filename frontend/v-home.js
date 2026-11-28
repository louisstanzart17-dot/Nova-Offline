/* Beranda: ringkasan dari data nyata. Tidak ada angka bawaan. */
const tkey = x => x.start || x.time || '99:99';
N.dayItems = (day, slot, edit) => {
  if (!slot) return '<div class="empty">Belum ada apa-apa di hari ini.</div>';
  const rows = [];
  slot.events.forEach(e => rows.push({ k: tkey(e), h: `<div class="item"><span class="dot c c-${e.category}"></span><div class="grow"><div class="t">${esc(e.title)}${e.recurring ? ' <span class="tiny muted">↻</span>' : ''}</div><div class="tiny muted">${esc(CATS[e.category])}${e.start ? ' · ' + e.start + (e.end ? '–' + e.end : '') : ' · seharian'}${e.location ? ' · ' + esc(e.location) : ''}</div></div>${edit ? `<button class="btn sm ghost" data-act="evEdit" data-id="${e.event_id}" data-day="${day}">Ubah</button>` : ''}</div>` }));
  slot.tasks.forEach(t => rows.push({ k: tkey(t), h: `<div class="item ${t.done ? 'done' : ''}"><button class="cb" role="checkbox" aria-checked="${t.done}" aria-label="Selesai" data-act="tkDone" data-id="${t.id}" data-v="${!t.done}">${t.done ? ico('check') : ''}</button><div class="grow"><div class="t">${esc(t.title)}</div><div class="tiny muted">${t.kind === 'study' ? 'Belajar' : t.kind === 'assignment' ? 'Tugas sekolah' : 'Tugas'}${t.time ? ' · ' + t.time : ''}${t.subject ? ' · ' + esc(t.subject) : ''}</div></div>${edit ? `<button class="btn sm ghost" data-act="tkEdit" data-id="${t.id}">Ubah</button>` : ''}</div>` }));
  slot.deadlines.forEach(t => rows.push({ k: '98:00', h: `<div class="item"><span class="dot c c-deadline"></span><div class="grow"><div class="t">Tenggat: ${esc(t.title)}</div></div></div>` }));
  slot.exams.forEach(x => rows.push({ k: '97:00', h: `<div class="item"><span class="dot c c-exam"></span><div class="grow"><div class="t">Ujian ${esc(x)}</div></div></div>` }));
  if (!rows.length) return '<div class="empty">Belum ada jadwal di hari ini.</div>';
  return rows.sort((a, b) => a.k.localeCompare(b.k)).map(r => r.h).join('');
};
N.goalItem = (g, edit = true) => `<div class="item ${g.done ? 'done' : ''}"><button class="cb" role="checkbox" aria-checked="${g.done}" aria-label="Selesai" data-act="gDone" data-id="${g.id}" data-v="${!g.done}">${g.done ? ico('check') : ''}</button><div class="grow"><div class="t">${esc(g.title)}</div><div class="tiny muted">${PRIO[g.priority]}${g.deadline_time ? ' · sebelum ' + g.deadline_time : ''}${g.progress && !g.done ? ' · ' + g.progress + '%' : ''}</div></div>${edit ? `<button class="btn sm ghost" data-act="gEdit" data-id="${g.id}">Ubah</button>` : ''}</div>`;
N.acts.tkDone = el => N.toggleDone('tasks', el.dataset.id, el.dataset.v === 'true');
N.acts.gDone = el => N.toggleDone('goals', el.dataset.id, el.dataset.v === 'true');

N.views.home = {
  async render(el) {
    const t = today(), tm = addDays(t, 1);
    const [cal, goals, fin, ac, je] = await Promise.all([N.get(`/calendar?start=${t}&end=${addDays(t, 7)}`), N.list('goals'), N.get('/finance/summary'), N.get('/academic/overview'), N.list('journal-entries', 'date=' + t)]);
    const gt = goals.filter(g => g.date === t), gm = goals.filter(g => g.date === tm), done = gt.filter(g => g.done).length;
    const name = (N.profile && N.profile.name) || 'Vanessa';
    const upcoming = Object.entries(cal.days).filter(([d]) => d > t).flatMap(([d, s]) => [...s.events.map(e => ({ d, title: e.title, c: e.category, s: e.start })), ...s.exams.map(x => ({ d, title: 'Ujian ' + x, c: 'exam' })), ...s.deadlines.map(x => ({ d, title: 'Tenggat: ' + x.title, c: 'deadline' }))]).sort((a, b) => (a.d + (a.s || '')).localeCompare(b.d + (b.s || ''))).slice(0, 7);
    let jhtml = `<div class="empty">Belum ada jurnal hari ini.<br><button class="btn sm sage" style="margin-top:8px" data-act="qJournal">${ico('pencil')}Tulis jurnal</button></div>`;
    if (je.length) {
      const pages = await N.list('journal-pages', 'entry_id=' + je[0].id);
      const p = pages.sort((a, b) => a.index - b.index)[0];
      const txt = p && p.canvas && p.canvas.objects ? p.canvas.objects.filter(o => o.text).map(o => o.text).join(' ').slice(0, 140) : '';
      jhtml = `<div class="row" style="align-items:flex-start">${p && p.thumbnail ? `<img class="j-thumb" src="${p.thumbnail}" alt="Halaman jurnal">` : ''}<div class="grow"><div class="t hand">${esc(je[0].title || 'Jurnal hari ini')}</div><p class="small muted">${esc(txt) || 'Halaman bergambar'}</p><button class="btn sm" style="margin-top:8px" data-act="openJ" data-d="${t}">Lanjut menulis</button></div></div>`;
    }
    const ep = ac.exam_period, hasBudget = !!fin.budget;
    el.innerHTML = `<div class="stack" style="gap:16px">
    <div class="card hero"><div class="novi-slot">${noviHTML(N.mood(done, gt.length))}</div><div class="grow"><p class="eyebrow">${fmtDate(t)}</p><h1 class="display">${greeting()}, ${esc(name)}!</h1>
      <p class="muted" style="margin-top:4px">${gt.length ? `${done} dari ${gt.length} target hari ini selesai.` : 'Belum ada target hari ini. Mau mulai dari satu hal kecil?'}</p>
      <div class="row wrap" style="margin-top:12px"><button class="btn" data-act="qTask">${ico('plus')}Tugas</button><button class="btn pink" data-act="gAdd" data-d="${t}">${ico('star')}Target</button><button class="btn sage" data-act="qJournal">${ico('pencil')}Jurnal</button></div></div>
      ${ep.phase !== 'after' && ep.days_to_start <= 60 ? `<div class="card pink" style="text-align:center;min-width:170px;cursor:pointer" data-act="go" data-v="academic"><p class="eyebrow">Ujian</p><div class="countdown">${ep.phase === 'during' ? 'Hari ini' : ep.days_to_start}</div><p class="small">${ep.phase === 'during' ? 'periode ujian berlangsung' : 'hari lagi'}</p></div>` : ''}</div>
    <div class="grid g2">
      <div class="card"><span class="tape"></span><h2 class="display">Jadwal hari ini</h2>${N.dayItems(t, cal.days[t])}</div>
      <div class="card lav"><span class="tape p"></span><h2 class="display">Target hari ini</h2>${gt.length ? gt.map(g => N.goalItem(g)).join('') : '<div class="empty">Belum ada target.</div>'}<button class="btn sm ghost" style="margin-top:8px" data-act="gAdd" data-d="${t}">${ico('plus')}Tambah</button></div>
      <div class="card sage"><h2 class="display">Target besok</h2>${gm.length ? gm.map(g => N.goalItem(g)).join('') : '<div class="empty">Belum ada. Rencanakan malam ini supaya besok tenang.</div>'}<div class="row" style="margin-top:8px"><button class="btn sm ghost" data-act="gAdd" data-d="${tm}">${ico('plus')}Tambah</button><button class="btn sm" data-act="say" data-t="Bantu susun jadwal besok yang realistis, jangan terlalu padat">Minta saran NOVI</button></div></div>
      <div class="card butter"><h2 class="display">Keuangan bulan ini</h2>
        ${fin.transaction_count || hasBudget ? `<div class="grid g3" style="gap:8px"><div><p class="tiny muted">Masuk</p><b class="tx-amt in">${rp(fin.income)}</b></div><div><p class="tiny muted">Keluar</p><b class="tx-amt out">${rp(fin.expense)}</b></div><div><p class="tiny muted">Saldo</p><b class="tx-amt">${rp(fin.available_balance)}</b></div></div>
        ${hasBudget && fin.spending_budget ? `<div class="bar ${fin.remaining_budget < 0 ? 'over' : ''}" style="margin:12px 0 4px"><i style="width:${Math.min(100, fin.expense / fin.spending_budget * 100)}%"></i></div><p class="tiny muted">${fin.remaining_budget >= 0 ? 'Sisa budget ' + rp(fin.remaining_budget) : 'Melebihi budget ' + rp(-fin.remaining_budget)}</p>` : '<p class="tiny muted" style="margin-top:8px">Atur budget bulanan di tab Keuangan.</p>'}` : '<div class="empty">Belum ada catatan keuangan bulan ini.<br><button class="btn sm pink" style="margin-top:8px" data-act="qExpense">Catat pengeluaran</button></div>'}
        <button class="btn sm ghost" style="margin-top:10px" data-act="go" data-v="finance">Buka keuangan</button></div>
      <div class="card pink"><h2 class="display">Jurnal hari ini</h2>${jhtml}</div>
      <div class="card blue"><h2 class="display">Segera datang</h2>${upcoming.length ? upcoming.map(u => `<div class="item"><span class="dot c c-${u.c}"></span><div class="grow"><div class="t">${esc(u.title)}</div><div class="tiny muted">${fmtDate(u.d)}${u.s ? ' · ' + u.s : ''}</div></div></div>`).join('') : '<div class="empty">Tujuh hari ke depan masih kosong.</div>'}</div>
    </div></div>`;
  },
};
N.acts.openJ = el => N.go('journal', { date: el.dataset.d });
