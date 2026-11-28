/* Keuangan: transaksi, budget, tabungan, MY LITTLE REWARD, grafik. Semua angka dari server. */
N.fin = { tab: 'summary', month: today().slice(0, 7) };
const shiftMonth = (m, n) => { const d = new Date(+m.slice(0, 4), +m.slice(5) - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const monthLabel = m => `${MON[+m.slice(5) - 1]} ${m.slice(0, 4)}`;
const VERDICT = { within_budget: ['sage', 'Masih masuk budget'], wait: ['butter', 'Lebih baik tunggu dulu'], save_more: ['pink', 'Tabung lebih banyak dulu'], unknown: ['lav', 'Belum bisa dinilai'] };

N.txModal = (kind, t = {}) => {
  const edit = !!t.id, cats = kind === 'income' ? INC_CATS : EXP_CATS, col = kind === 'income' ? 'income-transactions' : 'expense-transactions';
  N.modal(`<h2 class="display" style="margin-bottom:12px">${edit ? 'Ubah' : 'Catat'} ${kind === 'income' ? 'pemasukan' : 'pengeluaran'}</h2><form id="xf" class="formgrid">
    <label class="field">Jumlah (Rp)<input name="amount" type="number" inputmode="numeric" min="1" step="1" required value="${t.amount || ''}"></label>
    <label class="field">Tanggal<input name="date" type="date" required value="${t.date || today()}"></label>
    <label class="field full">Kategori<select name="category">${Object.entries(cats).map(([k, v]) => `<option value="${k}" ${(t.category || 'Other') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="field full">Keterangan<input name="description" maxlength="200" value="${esc(t.description || '')}" placeholder="mis. bakso kantin"></label>
    <div class="full row"><button class="btn ${kind === 'income' ? 'sage' : 'pink'}" type="submit">Simpan</button><button class="btn ghost" type="button" data-act="closeM">Batal</button>${edit ? '<button class="btn danger right" type="button" id="xdel">Hapus</button>' : ''}</div></form>`, s => {
    $('#xf', s).onsubmit = async ev => {
      ev.preventDefault(); const f = N.formData(ev.target);
      const body = { amount: Math.round(+f.amount), category: f.category, date: f.date, description: f.description };
      try { edit ? await N.patch(`/${col}/${t.id}`, body) : await N.post(`/${col}`, body); N.close(); N.toast(`${kind === 'income' ? 'Pemasukan' : 'Pengeluaran'} ${rp(body.amount)} tersimpan`); N.refresh(); } catch (x) { N.fail(x); }
    };
    const del = $('#xdel', s); if (del) del.onclick = async () => { if (await N.confirm('Hapus catatan ini?')) { await N.del(`/${col}/${t.id}`); N.refresh(); } };
  });
};

N.views.finance = {
  async render(el, params) {
    const F = N.fin; if (params.tab) { F.tab = params.tab; N.state.params = {}; }
    const s = await N.get('/finance/summary?month=' + F.month);
    const tabs = [['summary', 'Ringkasan'], ['tx', 'Transaksi'], ['budget', 'Budget'], ['savings', 'Tabungan'], ['reward', 'My Little Reward'], ['charts', 'Grafik']];
    el.innerHTML = `<div class="stack"><div class="cal-head"><h1 class="display grow">Keuangan</h1><button class="btn icon ghost" data-act="finMonth" data-n="-1" aria-label="Bulan lalu">${ico('left')}</button><b style="min-width:130px;text-align:center">${monthLabel(F.month)}</b><button class="btn icon ghost" data-act="finMonth" data-n="1" aria-label="Bulan depan">${ico('right')}</button>
      <button class="btn sage" data-act="finAdd" data-k="income">${ico('plus')}Pemasukan</button><button class="btn pink" data-act="finAdd" data-k="expense">${ico('plus')}Pengeluaran</button></div>
      <div class="tabs">${tabs.map(([k, l]) => `<button class="btn sm ${F.tab === k ? '' : 'ghost'}" data-act="finTab" data-t="${k}">${l}</button>`).join('')}</div><div id="fbody"></div></div>`;
    await N['fin_' + F.tab]($('#fbody', el), s);
  },
};
N.acts.finMonth = el => { N.fin.month = shiftMonth(N.fin.month, +el.dataset.n); N.render(); };
N.acts.finTab = el => { N.fin.tab = el.dataset.t; N.render(); };
N.acts.finAdd = el => N.txModal(el.dataset.k);

const catBars = (by, total, labels) => Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v], i) => `<div style="margin:8px 0"><div class="row between small"><b>${labels[k] || k}</b><span>${rp(v)} · ${total ? Math.round(v / total * 100) : 0}%</span></div><div class="bar"><i style="width:${total ? v / total * 100 : 0}%;background:${N.COLORS[i % N.COLORS.length]}"></i></div></div>`).join('');

N.fin_summary = async (el, s) => {
  if (!s.transaction_count && !s.budget) { el.innerHTML = `<div class="card"><div class="empty">Belum ada catatan di ${monthLabel(s.month)}.<br>Tambahkan pemasukan atau pengeluaran pertamamu, atau ketik ke NOVI: "tadi beli bakso 15 ribu".</div></div>`; return; }
  el.innerHTML = `<div class="grid g4 keep2"><div class="card sage"><p class="eyebrow">Pemasukan</p><div class="stat tx-amt in">${rp(s.income)}</div></div><div class="card pink"><p class="eyebrow">Pengeluaran</p><div class="stat tx-amt out">${rp(s.expense)}</div></div>
    <div class="card"><p class="eyebrow">Selisih bulan ini</p><div class="stat">${rp(s.month_balance)}</div></div><div class="card butter"><p class="eyebrow">Saldo tersedia</p><div class="stat">${rp(s.available_balance)}</div><p class="tiny muted">setelah tabungan</p></div></div>
    <div class="grid g2"><div class="card"><h2 class="display">Budget bulan ini</h2>${s.budget ? `<div class="bar ${s.remaining_budget < 0 ? 'over' : ''}"><i style="width:${Math.min(100, s.spending_budget ? s.expense / s.spending_budget * 100 : 0)}%"></i></div><p class="small" style="margin-top:6px">${rp(s.expense)} dari ${rp(s.spending_budget)} · ${s.remaining_budget >= 0 ? 'sisa ' + rp(s.remaining_budget) : 'lebih ' + rp(-s.remaining_budget)}</p>
      <p class="small muted" style="margin-top:6px">Fleksibel (belanja, hiburan, perawatan, lainnya): ${rp(s.flexible_spent)} dari ${rp(s.flexible_budget)}</p><p class="small muted">Alokasi tabungan: ${rp(s.budget.savings_allocation)}</p>` : '<div class="empty">Belum ada budget.<br><button class="btn sm" data-act="finTab" data-t="budget" style="margin-top:8px">Atur budget</button></div>'}</div>
      <div class="card"><h2 class="display">Pengeluaran per kategori</h2>${s.expense ? catBars(s.by_category, s.expense, EXP_CATS) : '<div class="empty">Belum ada pengeluaran.</div>'}</div></div>`;
};

N.fin_tx = async (el, s) => {
  const m = N.fin.month;
  const [inc, exp] = await Promise.all([N.list('income-transactions'), N.list('expense-transactions')]);
  const rows = [...inc.map(x => ({ ...x, k: 'income' })), ...exp.map(x => ({ ...x, k: 'expense' }))].filter(x => x.date.startsWith(m)).sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));
  el.innerHTML = `<div class="card">${rows.length ? rows.map(x => `<div class="item"><span class="dot" style="background:${x.k === 'income' ? 'var(--sage-d)' : 'var(--pink-d)'}"></span><div class="grow"><div class="t">${esc(x.description || (x.k === 'income' ? INC_CATS : EXP_CATS)[x.category])}</div><div class="tiny muted">${fmtDate(x.date)} · ${(x.k === 'income' ? INC_CATS : EXP_CATS)[x.category]}</div></div><span class="tx-amt ${x.k === 'income' ? 'in' : 'out'}">${x.k === 'income' ? '+' : '−'}${rp(x.amount)}</span><button class="btn sm ghost" data-act="txEdit" data-k="${x.k}" data-id="${x.id}">Ubah</button></div>`).join('') : `<div class="empty">Belum ada transaksi di ${monthLabel(m)}.</div>`}</div>`;
};
N.acts.txEdit = async el => N.txModal(el.dataset.k, await N.get(`/${el.dataset.k === 'income' ? 'income' : 'expense'}-transactions/${el.dataset.id}`));

N.fin_budget = async (el, s) => {
  const b = s.budget || {};
  el.innerHTML = `<div class="card" style="max-width:560px"><h2 class="display">Budget ${monthLabel(s.month)}</h2><form id="bf" class="formgrid" style="margin-top:10px">
    <label class="field full">Batas pengeluaran bulan ini (Rp)<input name="spending_budget" type="number" min="0" step="1000" required value="${b.spending_budget ?? ''}"></label>
    <label class="field">Alokasi tabungan (Rp)<input name="savings_allocation" type="number" min="0" step="1000" value="${b.savings_allocation ?? 0}"></label>
    <label class="field">Budget fleksibel (Rp)<input name="flexible_budget" type="number" min="0" step="1000" value="${b.flexible_budget ?? 0}"></label>
    <p class="tiny muted full">Budget fleksibel = jatah untuk belanja, hiburan, perawatan diri, dan lainnya. Dipakai NOVI saat menilai hadiah untukmu.</p>
    <div class="full row"><button class="btn" type="submit">Simpan budget</button></div></form></div>`;
  $('#bf', el).onsubmit = async ev => {
    ev.preventDefault(); const f = N.formData(ev.target), body = { month: s.month, spending_budget: +f.spending_budget, savings_allocation: +f.savings_allocation, flexible_budget: +f.flexible_budget };
    try { b.id ? await N.patch('/budgets/' + b.id, body) : await N.post('/budgets', body); N.toast('Budget tersimpan ♡'); N.refresh(); } catch (x) { N.fail(x); }
  };
};

N.fin_savings = async (el, s) => {
  const list = await N.list('savings-goals');
  el.innerHTML = `<div class="row" style="margin-bottom:10px"><p class="muted grow">Dana tabungan dikurangkan dari saldo tersedia (${rp(s.available_balance)}).</p><button class="btn" data-act="svEdit">${ico('plus')}Target tabungan</button></div>
    <div class="grid g2">${list.length ? list.map(g => { const p = Math.min(100, g.current / g.target * 100); return `<div class="card ${p >= 100 ? 'sage' : ''}"><div class="row between"><h2 class="display">${esc(g.name)}</h2><button class="btn sm ghost" data-act="svEdit" data-id="${g.id}">Ubah</button></div>
      <div class="bar ok" style="margin:6px 0"><i style="width:${p}%"></i></div><p class="small"><b>${rp(g.current)}</b> dari ${rp(g.target)} (${Math.round(p)}%)${g.target_date ? ' · target ' + fmtShort(g.target_date) : ''}</p>
      <div class="row" style="margin-top:10px"><button class="btn sm sage" data-act="svFund" data-id="${g.id}" data-s="1">+ Tambah dana</button><button class="btn sm ghost" data-act="svFund" data-id="${g.id}" data-s="-1">Ambil dana</button></div></div>`; }).join('') : '<div class="card"><div class="empty">Belum ada target tabungan.</div></div>'}</div>`;
};
N.acts.svEdit = async el => {
  const g = el.dataset.id ? await N.get('/savings-goals/' + el.dataset.id) : {}, edit = !!g.id;
  N.modal(`<h2 class="display" style="margin-bottom:12px">${edit ? 'Ubah' : 'Baru'} target tabungan</h2><form id="sf" class="formgrid"><label class="field full">Nama<input name="name" required value="${esc(g.name || '')}"></label>
    <label class="field">Target (Rp)<input name="target" type="number" min="1" required value="${g.target || ''}"></label><label class="field">Tanggal target (opsional)<input name="target_date" type="date" value="${g.target_date || ''}"></label>
    <div class="full row"><button class="btn" type="submit">Simpan</button><button class="btn ghost" type="button" data-act="closeM">Batal</button>${edit ? '<button class="btn danger right" type="button" id="sdel">Hapus</button>' : ''}</div></form>`, s => {
    $('#sf', s).onsubmit = async ev => { ev.preventDefault(); const f = N.formData(ev.target), body = { name: f.name, target: +f.target, target_date: f.target_date || null, ...(edit ? {} : { current: 0 }) }; try { edit ? await N.patch('/savings-goals/' + g.id, body) : await N.post('/savings-goals', body); N.close(); N.refresh(); } catch (x) { N.fail(x); } };
    const d = $('#sdel', s); if (d) d.onclick = async () => { if (await N.confirm('Hapus target tabungan? Dana di dalamnya kembali ke saldo tersedia.')) { await N.del('/savings-goals/' + g.id); N.refresh(); } };
  });
};
N.acts.svFund = async el => {
  const g = await N.get('/savings-goals/' + el.dataset.id), sign = +el.dataset.s;
  N.modal(`<h2 class="display" style="margin-bottom:12px">${sign > 0 ? 'Tambah dana ke' : 'Ambil dana dari'} ${esc(g.name)}</h2><form id="ff" class="stack"><label class="field">Jumlah (Rp)<input name="a" type="number" min="1" required></label><div class="row"><button class="btn sage" type="submit">Simpan</button><button class="btn ghost" type="button" data-act="closeM">Batal</button></div></form>`, s => {
    $('#ff', s).onsubmit = async ev => {
      ev.preventDefault(); const a = Math.round(+N.formData(ev.target).a); const fin = await N.get('/finance/summary');
      if (sign > 0 && a > fin.available_balance) return N.toast(`Saldo tersedia hanya ${rp(fin.available_balance)}.`, { err: true });
      if (sign < 0 && a > g.current) return N.toast(`Dana di sini hanya ${rp(g.current)}.`, { err: true });
      await N.patch('/savings-goals/' + g.id, { current: g.current + sign * a }); N.close(); N.toast(sign > 0 ? 'Dana ditabung ♡' : 'Dana diambil'); N.refresh();
    };
  });
};

N.fin_reward = async (el, s) => {
  const [wl, hist] = await Promise.all([N.list('wishlists'), N.list('reward-history')]);
  const open = wl.filter(w => w.status === 'wishlist'), other = wl.filter(w => w.status !== 'wishlist');
  const evalHtml = ev => { if (!ev) return ''; const [c, l] = VERDICT[ev.verdict] || VERDICT.unknown; return `<div class="card ${c}" style="margin-top:10px;padding:12px 14px"><b>${ev.label || l}</b>${ev.message ? `<p class="small">${esc(ev.message)}</p>` : ''}<ul class="small" style="margin:6px 0 0 18px;padding:0">${(ev.reasons || []).map(r => `<li>${esc(r)}</li>`).join('')}</ul><p class="tiny muted" style="margin-top:6px">${esc(ev.note || '')}${ev.date ? ' · dinilai ' + fmtShort(ev.date) : ''}</p></div>`; };
  el.innerHTML = `<div class="card pink"><span class="tape"></span><h2 class="display">My Little Reward</h2><p class="muted small">Daftar keinginan yang menyenangkan. NOVI hanya membantu menimbang berdasarkan catatanmu. Tidak ada tekanan untuk membeli, dan keputusan selalu milikmu ♡</p><button class="btn pink" style="margin-top:10px" data-act="wlEdit">${ico('plus')}Tambah keinginan</button></div>
    <div class="grid g2" style="margin-top:14px">${open.length ? open.map(w => `<div class="card"><div class="row between"><h2 class="display">${esc(w.name)}</h2><span class="pill ${w.priority === 'high' ? 'pink' : 'lav'}">${PRIO[w.priority]}</span></div>
      <p class="stat" style="margin:4px 0">${rp(w.price)}</p><p class="tiny muted">${EXP_CATS[w.category] || w.category}${w.desired_date ? ' · ingin sekitar ' + fmtShort(w.desired_date) : ''}</p>${evalHtml(w.last_evaluation)}
      <div class="row wrap" style="margin-top:10px"><button class="btn sm" data-act="wlEval" data-id="${w.id}">Nilai bersama NOVI</button><button class="btn sm sage" data-act="wlBought" data-id="${w.id}">Sudah kubeli</button><button class="btn sm ghost" data-act="wlEdit" data-id="${w.id}">Ubah</button></div></div>`).join('') : '<div class="card"><div class="empty">Belum ada keinginan di daftar.</div></div>'}</div>
    <div class="grid g2" style="margin-top:14px"><div class="card butter"><div class="row between"><h2 class="display">Pencapaian kecil</h2><button class="btn sm" data-act="msAdd">${ico('plus')}Baru</button></div>
      ${hist.filter(h => h.kind === 'milestone').length ? hist.filter(h => h.kind === 'milestone').map(h => `<div class="item ${h.achieved ? 'done' : ''}"><button class="cb" role="checkbox" aria-checked="${h.achieved}" data-act="msDone" data-id="${h.id}" data-v="${!h.achieved}" aria-label="Tercapai">${h.achieved ? ico('check') : ''}</button><div class="grow"><div class="t">${esc(h.title)}</div><div class="tiny muted">${h.amount ? 'hadiah sekitar ' + rp(h.amount) + ' · ' : ''}${fmtShort(h.date)}</div></div><button class="btn sm ghost" data-act="msDel" data-id="${h.id}" aria-label="Hapus">${ico('trash')}</button></div>`).join('') : '<div class="empty">Tulis pencapaian yang ingin kamu rayakan, mis. "Tabungan laptop 25%".</div>'}</div>
      <div class="card"><h2 class="display">Riwayat hadiah</h2>${hist.filter(h => h.kind === 'purchase').length || other.length ? [...hist.filter(h => h.kind === 'purchase').map(h => `<div class="item"><div class="grow"><div class="t">${esc(h.title)}</div><div class="tiny muted">${fmtDate(h.date)}${h.note ? ' · ' + esc(h.note) : ''}</div></div><b>${rp(h.amount)}</b></div>`), ...other.filter(w => w.status === 'dropped').map(w => `<div class="item done"><div class="grow"><div class="t">${esc(w.name)}</div><div class="tiny muted">tidak jadi</div></div></div>`)].join('') : '<div class="empty">Belum ada riwayat.</div>'}</div></div>`;
};
N.acts.wlEdit = async el => {
  const w = el.dataset.id ? await N.get('/wishlists/' + el.dataset.id) : {}, edit = !!w.id;
  N.modal(`<h2 class="display" style="margin-bottom:12px">${edit ? 'Ubah' : 'Tambah'} keinginan</h2><form id="wf" class="formgrid"><label class="field full">Nama barang<input name="name" required value="${esc(w.name || '')}"></label>
    <label class="field">Harga (Rp)<input name="price" type="number" min="1" required value="${w.price || ''}"></label><label class="field">Kategori<select name="category">${Object.entries(EXP_CATS).map(([k, v]) => `<option value="${k}" ${(w.category || 'Shopping') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="field">Seberapa ingin?<select name="priority">${Object.entries(PRIO).map(([k, v]) => `<option value="${k}" ${(w.priority || 'normal') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label class="field">Kira-kira kapan (opsional)<input type="date" name="desired_date" value="${w.desired_date || ''}"></label>
    <div class="full row"><button class="btn pink" type="submit">Simpan</button><button class="btn ghost" type="button" data-act="closeM">Batal</button>${edit ? '<button class="btn danger right" type="button" id="wdel">Hapus</button>' : ''}</div></form>`, s => {
    $('#wf', s).onsubmit = async ev => { ev.preventDefault(); const f = N.formData(ev.target), body = { name: f.name, price: +f.price, category: f.category, priority: f.priority, desired_date: f.desired_date || null, last_evaluation: null }; try { edit ? await N.patch('/wishlists/' + w.id, body) : await N.post('/wishlists', body); N.close(); N.refresh(); } catch (x) { N.fail(x); } };
    const d = $('#wdel', s); if (d) d.onclick = async () => { if (await N.confirm('Hapus dari daftar keinginan?')) { await N.del('/wishlists/' + w.id); N.refresh(); } };
  });
};
N.acts.wlEval = async el => { try { await N.post('/finance/evaluate', { wishlist_id: el.dataset.id }); N.refresh(); } catch (e) { N.fail(e); } };
N.acts.wlBought = async el => {
  const w = await N.get('/wishlists/' + el.dataset.id);
  N.modal(`<h2 class="display">Selamat! ${esc(w.name)} ♡</h2><form id="bf2" class="stack" style="margin-top:10px"><label class="field">Harga sebenarnya (Rp)<input name="amount" type="number" min="1" required value="${w.price}"></label>
    <label class="chk"><input type="checkbox" name="rec">Catat juga sebagai pengeluaran (${EXP_CATS[w.category] || w.category})</label><p class="tiny muted">Tidak dicatat otomatis supaya keuanganmu tidak tercatat dobel.</p><div class="row"><button class="btn sage" type="submit">Simpan</button><button class="btn ghost" type="button" data-act="closeM">Batal</button></div></form>`, s => {
    $('#bf2', s).onsubmit = async ev => { ev.preventDefault(); const f = N.formData(ev.target), amount = Math.round(+f.amount);
      await N.patch('/wishlists/' + w.id, { status: 'bought' }); await N.post('/reward-history', { kind: 'purchase', title: w.name, amount, date: today(), achieved: true, wishlist_id: w.id });
      if (f.rec) await N.post('/expense-transactions', { amount, category: w.category in EXP_CATS ? w.category : 'Shopping', date: today(), description: w.name });
      N.close(); N.toast('Tersimpan. Semoga senang dengan hadiahmu ♡'); N.refresh(); };
  });
};
N.acts.msAdd = () => N.modal(`<h2 class="display">Pencapaian baru</h2><form id="mf" class="stack" style="margin-top:10px"><label class="field">Pencapaian<input name="title" required maxlength="200"></label><label class="field">Hadiah kecil (Rp, opsional)<input name="amount" type="number" min="0" value="0"></label><div class="row"><button class="btn" type="submit">Simpan</button><button class="btn ghost" type="button" data-act="closeM">Batal</button></div></form>`, s => {
  $('#mf', s).onsubmit = async ev => { ev.preventDefault(); const f = N.formData(ev.target); await N.post('/reward-history', { kind: 'milestone', title: f.title, amount: +f.amount || 0, date: today() }); N.close(); N.refresh(); };
});
N.acts.msDone = async el => { await N.patch('/reward-history/' + el.dataset.id, { achieved: el.dataset.v === 'true' }); if (el.dataset.v === 'true') N.toast('Pencapaian tercapai! Pantas dirayakan ♡'); N.refresh(); };
N.acts.msDel = async el => { if (await N.confirm('Hapus pencapaian ini?')) { await N.del('/reward-history/' + el.dataset.id); N.refresh(); } };

N.fin_charts = async (el, s) => {
  if (!s.transaction_count && s.history.every(h => !h.income && !h.expense)) { el.innerHTML = '<div class="card"><div class="empty">Grafik akan muncul setelah ada transaksi.</div></div>'; return; }
  const top = Object.entries(s.by_category).sort((a, b) => b[1] - a[1])[0], days = Object.keys(s.daily_expense).length;
  el.innerHTML = `<div class="grid g2"><div class="card"><h2 class="display">Pengeluaran harian</h2><div class="chartbox"><canvas id="c1"></canvas></div></div><div class="card"><h2 class="display">Pemasukan vs pengeluaran</h2><div class="chartbox"><canvas id="c2"></canvas></div></div>
    <div class="card"><h2 class="display">Per kategori</h2><div class="chartbox"><canvas id="c3"></canvas></div></div>
    <div class="card butter"><h2 class="display">Rekap ${monthLabel(s.month)}</h2><p>Pemasukan <b>${rp(s.income)}</b>, pengeluaran <b>${rp(s.expense)}</b>, selisih <b>${rp(s.month_balance)}</b>.</p>${top ? `<p style="margin-top:6px">Kategori terbesar: <b>${EXP_CATS[top[0]] || top[0]}</b> (${rp(top[1])}).</p>` : ''}<p style="margin-top:6px">${days ? `Rata-rata ${rp(s.expense / days)} per hari yang ada pengeluaran (${days} hari).` : 'Belum ada pengeluaran bulan ini.'}</p></div></div>`;
  const daysInMonth = new Date(+s.month.slice(0, 4), +s.month.slice(5), 0).getDate();
  N.chart($('#c1', el), { type: 'bar', data: { labels: Array.from({ length: daysInMonth }, (_, i) => i + 1), datasets: [{ label: 'Pengeluaran', data: Array.from({ length: daysInMonth }, (_, i) => s.daily_expense[`${s.month}-${pad(i + 1)}`] || 0), backgroundColor: '#F4B3C8', borderRadius: 6 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { ticks: { callback: v => 'Rp' + (v / 1000) + 'rb' } } } } });
  N.chart($('#c2', el), { type: 'bar', data: { labels: s.history.map(h => MON[+h.month.slice(5) - 1].slice(0, 3)), datasets: [{ label: 'Masuk', data: s.history.map(h => h.income), backgroundColor: '#A9CBA0', borderRadius: 6 }, { label: 'Keluar', data: s.history.map(h => h.expense), backgroundColor: '#F4B3C8', borderRadius: 6 }] }, options: { maintainAspectRatio: false, scales: { y: { ticks: { callback: v => 'Rp' + (v / 1000) + 'rb' } } } } });
  const cats = Object.entries(s.by_category);
  N.chart($('#c3', el), { type: 'doughnut', data: { labels: cats.map(([k]) => EXP_CATS[k] || k), datasets: [{ data: cats.map(([, v]) => v), backgroundColor: N.COLORS, borderWidth: 2, borderColor: '#fff' }] }, options: { maintainAspectRatio: false, plugins: { legend: { position: 'right' } } } });
};
