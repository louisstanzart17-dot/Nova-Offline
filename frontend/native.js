/* Notifikasi: Android (Capacitor Local Notifications, jalan offline) dengan cadangan Notification API di web. */
N.LN = () => (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() && Capacitor.Plugins && Capacitor.Plugins.LocalNotifications) || null;
N.isNative = () => !!N.LN();
N.chanId = (base, s) => `${base}-${s.vibrate ? 'v' : 'x'}${s.sound ? 's' : 'x'}`;

N.ensureChannels = async (plan) => {
  const LN = N.LN(); if (!LN) return;
  const s = plan.settings;
  for (const [base, [name, imp]] of Object.entries(plan.channels)) {
    await LN.createChannel({ id: N.chanId(base, s), name, description: `Pengingat ${name.toLowerCase()} dari NOVA`, importance: imp, visibility: 1, vibration: !!s.vibrate, ...(s.sound ? { sound: 'nova_chime.wav' } : {}) }).catch(() => { });
  }
};

N.askNotifPermission = async () => {
  const LN = N.LN();
  if (LN) { const r = await LN.requestPermissions(); return r.display === 'granted'; }
  if (!('Notification' in window)) return false;
  return (await Notification.requestPermission()) === 'granted';
};

N.exactAlarmStatus = async () => {
  const LN = N.LN(); if (!LN || !LN.checkExactNotificationSetting) return 'n/a';
  try { return (await LN.checkExactNotificationSetting()).exact_alarm; } catch { return 'n/a'; }
};
N.askExactAlarm = async () => { const LN = N.LN(); if (LN && LN.changeExactNotificationSetting) await LN.changeExactNotificationSetting(); };

N._timers = [];
N.syncNotifications = async (opt = {}) => {
  let plan;
  try { plan = await N.get('/notifications/plan?days=14'); localStorage.setItem('nova-plan', JSON.stringify(plan)); }
  catch (e) { const c = localStorage.getItem('nova-plan'); if (!c) return { ok: false, reason: 'offline' }; plan = JSON.parse(c); }
  N.plan = plan; N.assistRefresh && N.assistRefresh();
  const LN = N.LN();
  if (LN) {
    try {
      let perm = await LN.checkPermissions(); if (perm.display !== 'granted' && opt.ask) perm = await LN.requestPermissions();
      if (perm.display !== 'granted') return { ok: false, reason: 'permission', count: plan.notifications.length };
      await N.ensureChannels(plan);
      const pend = await LN.getPending(); if (pend.notifications.length) await LN.cancel({ notifications: pend.notifications.map(n => ({ id: n.id })) });
      const list = plan.notifications.filter(n => new Date(n.at) > new Date()).map(n => ({
        id: n.id, title: n.title, body: n.body, channelId: N.chanId(n.channel, plan.settings),
        schedule: { at: new Date(n.at), allowWhileIdle: true }, extra: { kind: n.kind },
      }));
      if (list.length) await LN.schedule({ notifications: list });
      return { ok: true, count: list.length, native: true };
    } catch (e) { return { ok: false, reason: e.message }; }
  }
  // Web: hanya berfungsi selama halaman terbuka
  N._timers.forEach(clearTimeout); N._timers = [];
  if ('Notification' in window && Notification.permission === 'granted') {
    const now = Date.now();
    plan.notifications.forEach(n => { const ms = new Date(n.at) - now; if (ms > 0 && ms < 6 * 3600e3) N._timers.push(setTimeout(() => new Notification(n.title, { body: n.body, tag: String(n.id) }), ms)); });
  }
  return { ok: true, count: plan.notifications.length, native: false };
};

N.testNotification = async () => {
  if (!(await N.askNotifPermission())) return N.toast('Izin notifikasi belum diberikan.', { err: true });
  const LN = N.LN();
  if (LN) {
    const s = (N.plan && N.plan.settings) || { vibrate: true, sound: true };
    await N.ensureChannels(N.plan || { settings: s, channels: { 'nova-custom': ['Pengingat', 4] } });
    await LN.schedule({ notifications: [{ id: 999001, title: 'Tes dari NOVA ♡', body: 'Kalau ini muncul, pengingatmu siap!', channelId: N.chanId('nova-custom', s), schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true } }] });
  } else setTimeout(() => new Notification('Tes dari NOVA ♡', { body: 'Kalau ini muncul, pengingatmu siap!' }), 5000);
  N.toast('Notifikasi tes akan muncul dalam 5 detik.');
};

/* Simpan/bagikan file (cadangan). Di Android: tulis ke cache lalu buka lembar "Bagikan" (simpan ke Drive/WhatsApp/Files).
   Unduhan blob biasa tidak andal di WebView Android, jadi itu hanya cadangan terakhir. */
N.saveFile = async (blob, name) => {
  const P = window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() && Capacitor.Plugins;
  if (P && P.Filesystem && P.Share) {
    try {
      const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
      const w = await P.Filesystem.writeFile({ path: name, data, directory: 'CACHE' });
      await P.Share.share({ title: name, url: w.uri, dialogTitle: 'Simpan cadangan NOVA' });
      return true;
    } catch (e) { if (e && /cancel/i.test(String(e.message || e))) return false; }
  }
  N.download(blob, name); return true;
};
