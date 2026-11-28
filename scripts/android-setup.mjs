// Menyiapkan proyek Android setelah "cap add android": izin, ikon notifikasi, dan suara notifikasi.
// Aman dijalankan berkali-kali.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const app = path.join(root, 'android', 'app', 'src', 'main');
if (!fs.existsSync(app)) { console.error('Folder android/ belum ada. Jalankan: npm run android:add'); process.exit(1); }

// 1) Izin di AndroidManifest.xml
const mf = path.join(app, 'AndroidManifest.xml');
let xml = fs.readFileSync(mf, 'utf8');
const perms = ['android.permission.INTERNET', 'android.permission.POST_NOTIFICATIONS', 'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.VIBRATE', 'android.permission.RECEIVE_BOOT_COMPLETED', 'android.permission.WAKE_LOCK'];
let added = [];
for (const p of perms) {
  if (!xml.includes(`"${p}"`)) { xml = xml.replace('</manifest>', `    <uses-permission android:name="${p}" />\n</manifest>`); added.push(p); }
}
fs.writeFileSync(mf, xml);

// 2) Ikon status bar untuk notifikasi (vektor putih, bentuk bintang kecil)
const drawable = path.join(app, 'res', 'drawable'); fs.mkdirSync(drawable, { recursive: true });
fs.writeFileSync(path.join(drawable, 'ic_stat_nova.xml'), `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
    <path android:fillColor="#FFFFFFFF" android:pathData="M12,2l2.6,6.4L21,9.2l-5,4.4L17.4,20L12,16.6L6.6,20L8,13.6L3,9.2l6.4,-0.8z"/>
</vector>
`);

// 3) Suara notifikasi
const raw = path.join(app, 'res', 'raw'); fs.mkdirSync(raw, { recursive: true });
fs.copyFileSync(path.join(root, 'android-assets', 'res', 'raw', 'nova_chime.wav'), path.join(raw, 'nova_chime.wav'));

console.log('Android siap. Izin ditambahkan:', added.length ? added.join(', ') : '(sudah lengkap)');
