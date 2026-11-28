/* Panel kanan: asisten Gemini (function calling), pengingat, aksi cepat, motivasi. */
const MOTIV = ['Langkah kecil hari ini tetap hitungan, lho ♡', 'Istirahat juga bagian dari belajar. Minum air dulu?', 'Kamu tidak harus sempurna, cukup lanjut sedikit demi sedikit.', 'Satu hal selesai hari ini sudah keren!', 'Pelan-pelan juga sampai. NOVI percaya padamu.', 'Tidur cukup bikin ingatan lebih kuat sebelum ujian.'];
N.chat = { id: localStorage.getItem('nova-conv') || null, busy: false };

N.buildAssistant = () => {
  $('#assist').innerHTML = `
  <div class="a-head"><div id="a-novi" style="width:54px">${noviHTML('happy', { item: null })}</div><div class="grow"><h2 class="display" style="font-size:18px">NOVI</h2><p class="tiny muted" id="a-status">Asisten pribadimu</p></div>
    <button class="btn icon ghost" id="a-close" aria-label="Tutup" style="display:none">${ico('close')}</button></div>
  <div class="side-box"><div class="card butter" style="padding:10px 14px"><p class="small hand" id="motiv"></p></div></div>
  <div class="side-box"><h3>Pengingat berikutnya</h3><div id="reminders" class="small"></div></div>
  <div class="side-box"><h3>Aksi cepat</h3><div class="row wrap">
    <button class="btn sm" data-act="qTask">${ico('plus')}Tugas</button><button class="btn sm pink" data-act="qExpense">${ico('wallet')}Pengeluaran</button>
    <button class="btn sm sage" data-act="qJournal">${ico('pencil')}Jurnal</button><button class="btn sm butter" data-act="qReward">${ico('heart')}Hadiah</button></div></div>
  <div id="chatlog" aria-live="polite"></div><div class="quick" id="quick"></div>
  <form class="composer" id="composer"><textarea id="cin" rows="1" placeholder="Tulis: besok jam 4 sore les, aku udah makan 15 ribu…" aria-label="Pesan untuk NOVI"></textarea>
    <button class="btn icon" type="submit" aria-label="Kirim">${ico('send')}</button></form>`;
  $('#motiv').textContent = MOTIV[new Date().getDate() % MOTIV.length];
  $('#composer').onsubmit = e => { e.preventDefault(); const v = $('#cin').value.trim(); if (v) { $('#cin').value = ''; N.send(v); } };
  $('#cin').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#composer').requestSubmit(); } });
  $('#a-close').onclick = () => $('#assist').classList.remove('open');
  $('#btn-assist').onclick = () => $('#assist').classList.add('open');
  const mq = matchMedia('(max-width:1180px)'); const sync = () => $('#a-close').style.display = mq.matches ? '' : 'none'; sync(); mq.addEventListener('change', sync);
  N.loadHistory();
};

N.assistRefresh = () => {
  const el = $('#reminders'); if (!el) return;
  const list = ((N.plan && N.plan.notifications) || []).slice(0, 4);
  el.innerHTML = list.length ? list.map(n => `<div class="item"><span class="dot c c-${n.kind === 'goals' || n.kind === 'study' || n.kind === 'custom' ? 'personal' : n.kind}"></span><div class="grow"><div class="t">${esc(n.title)}</div><div class="tiny muted">${esc(fmtShort(n.at.slice(0, 10)))} · ${esc(n.at.slice(11, 16))}</div></div></div>`).join('') : '<div class="empty tiny">Belum ada pengingat terjadwal.</div>';
};

const addMsg = (cls, text) => { const d = document.createElement('div'); d.className = cls; d.textContent = text; $('#chatlog').append(d); $('#chatlog').scrollTop = 1e9; return d; };
N.loadHistory = async () => {
  const log = $('#chatlog'); log.innerHTML = '';
  let msgs = []; if (N.chat.id) { try { msgs = await N.get(`/conversations/${N.chat.id}/messages`); } catch { } }
  if (!msgs.length) addMsg('msg m', 'Hai! Aku NOVI ♡ Ceritakan saja jadwalmu atau pengeluaranmu, nanti langsung aku catat. Contoh: "besok jam 4 sore les kimia" atau "tadi beli bakso 15 ribu".');
  msgs.forEach(m => addMsg('msg ' + (m.role === 'user' ? 'u' : 'm'), m.text));
};

N.summarize = a => {
  const r = a.result || {};
  if (r.needs_confirmation) return { cls: 'act ask', ask: 'confirm', text: a.name === 'create_study_plan' ? `Usulan rencana belajar (${(r.sessions || []).length} sesi, ${r.total_planned} menit):\n` + (r.sessions || []).map(s => `• ${fmtShort(s.date)} ${s.time} (${s.minutes} mnt)`).join('\n') + (r.unplaced_minutes ? `\n${r.unplaced_minutes} menit belum muat.` : '') : (r.message || 'Perlu konfirmasi.') };
  if (r.conflicts && r.conflicts.length) return { cls: 'act ask', ask: 'conflict', text: 'Bentrok dengan: ' + r.conflicts.map(c => `${c.title} (${c.start}-${c.end})`).join(', ') };
  if (r.candidates) return { cls: 'act ask', text: 'Ada beberapa yang cocok: ' + r.candidates.map(c => c.title).join(' / ') };
  if (!r.ok) return { cls: 'act bad', text: '✗ Belum tersimpan: ' + (r.error || 'gagal') };
  const t = {
    add_expense: () => `✓ Pengeluaran ${rp(r.expense.amount)} · ${EXP_CATS[r.expense.category] || r.expense.category}`,
    add_income: () => `✓ Pemasukan ${rp(r.income.amount)} · ${INC_CATS[r.income.category] || r.income.category}`,
    create_task: () => `✓ Tugas "${r.task.title}"${r.task.date ? ' · ' + fmtShort(r.task.date) : ''}${r.task.time ? ' ' + r.task.time : ''}`,
    update_task: () => `✓ Tugas "${r.task.title}" diperbarui`, delete_task: () => `✓ Tugas "${r.deleted.title}" dihapus`,
    create_event: () => `✓ Kegiatan "${r.event.title}" · ${fmtShort(r.event.date)}${r.event.start ? ' ' + r.event.start : ''}`,
    create_goal: () => `✓ Target "${r.goal.title}" · ${fmtShort(r.goal.date)}`, complete_goal: () => `✓ Target "${r.goal.title}" ${r.goal.done ? 'selesai' : 'dibuka lagi'}`,
    create_budget: () => `✓ Budget ${r.budget.month}: ${rp(r.budget.spending_budget)}`, create_journal_entry: () => `✓ Jurnal ${fmtShort(r.entry.date)} dibuat`,
    update_journal_entry: () => '✓ Jurnal diperbarui', create_study_plan: () => `✓ ${r.created_task_ids.length} sesi belajar disimpan`,
  }[a.name];
  return t ? { cls: 'act', text: t() } : null;
};

N.send = async (text) => {
  if (N.chat.busy) return; N.chat.busy = true;
  addMsg('msg u', text); $('#quick').innerHTML = '';
  const typing = document.createElement('div'); typing.className = 'msg m typing'; typing.innerHTML = '<span></span><span></span><span></span>'; $('#chatlog').append(typing);
  $('#a-novi').innerHTML = noviHTML('thinking', { item: null });
  try {
    if (N.cur && N.cur.beforeChat) await N.cur.beforeChat();
    const r = await N.post('/chat', { message: text, conversation_id: N.chat.id });
    N.chat.id = r.conversation_id; localStorage.setItem('nova-conv', r.conversation_id); typing.remove();
    let ask = null, wrote = false;
    r.actions.forEach(a => { const s = N.summarize(a); if (s) { addMsg(s.cls, s.text); if (s.ask) ask = s.ask; } if (a.result && a.result.ok && !/^(get_|list_|evaluate)/.test(a.name)) wrote = true; });
    addMsg('msg m', r.reply);
    if (ask === 'confirm') $('#quick').innerHTML = `<button class="btn sm sage" data-act="say" data-t="Ya, lanjutkan">Ya, lanjutkan</button><button class="btn sm ghost" data-act="say" data-t="Batal">Batal</button>`;
    if (ask === 'conflict') $('#quick').innerHTML = `<button class="btn sm sage" data-act="say" data-t="Tetap masukkan meski bentrok">Tetap masukkan</button><button class="btn sm ghost" data-act="say" data-t="Cari jam lain yang kosong">Cari jam lain</button>`;
    $('#a-novi').innerHTML = noviHTML(wrote ? 'celebrating' : 'happy', { item: null });
    if (wrote) { if (N.state.view === 'journal' && r.actions.some(a => /journal/.test(a.name) && a.result.ok)) N.render(); else N.refresh(); N.syncNotifications(); }
  } catch (e) {
    typing.remove(); $('#a-novi').innerHTML = noviHTML('confused', { item: null });
    if (!e.auth) addMsg('msg m', e.offline ? 'Server tidak terjangkau, jadi belum ada yang tersimpan. Coba lagi ya.' : 'Maaf, ' + e.message + (/GEMINI_API_KEY/.test(e.message) ? '\n(Isi GEMINI_API_KEY di file .env server, lalu jalankan ulang.)' : ''));
  } finally { N.chat.busy = false; }
};
N.acts.say = el => N.send(el.dataset.t);
N.acts.qTask = () => N.taskModal({ date: today() });
N.acts.qExpense = () => N.txModal('expense');
N.acts.qJournal = () => N.go('journal', { date: today(), create: true });
N.acts.qReward = () => N.go('finance', { tab: 'reward' });
