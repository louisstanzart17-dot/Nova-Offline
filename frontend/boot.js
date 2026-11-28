N.start = async () => {
  if (N.local()) {
    try { await NovaLocal.ready; N.health = await N.get('/health'); N.profile = await N.get('/profile'); }
    catch (e) { N.profile = {}; N.toast('Penyimpanan di perangkat gagal dibuka: ' + (e.message || e), { err: true }); }
    N.buildAssistant(); N.go(N.state.view || 'home'); N.syncNotifications();
    const sp1 = $('#splash'); if (sp1) { sp1.style.opacity = 0; setTimeout(() => sp1.remove(), 450); }
    return;
  }
  if (N.isNative() && !N.base()) { N.showLogin(); $('#loginhint').textContent = 'Hubungkan aplikasi ke server NOVA-mu: isi alamat server di bawah.'; return; }
  try {
    const h = await fetch(N.url('/api/health')).then(r => r.json());
    if (h.auth_required && !N.token()) { N.showLogin(); return; }
    N.health = h;
    N.profile = await N.get('/profile').catch(e => { if (e.auth) throw e; return {}; });
  } catch (e) { if (e.auth) return; N.setOnline(false); N.profile = {}; }
  N.buildAssistant();
  N.go(N.state.view || 'home');
  N.syncNotifications();
  const sp = $('#splash'); if (sp) { sp.style.opacity = 0; setTimeout(() => sp.remove(), 450); }
};
window.addEventListener('DOMContentLoaded', () => {
  $('#splash-novi').innerHTML = `<div style="width:170px">${noviHTML('happy')}</div>`;
  N.buildNav(); if (!N.local()) N.initLogin(); N.start();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { N.refresh(); N.syncNotifications(); } });
  window.addEventListener('online', () => { N.refresh(); N.syncNotifications(); });
});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) { /* PWA opsional: lihat README */ }
