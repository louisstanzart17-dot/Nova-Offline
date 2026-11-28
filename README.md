# NOVA 2.0 — Sistem Manajemen Hidup Pribadi

Aplikasi pribadi untuk jadwal, kalender, jurnal scrapbook, keuangan, target harian, mode akademik (kelas XII-4 SB), dan asisten **NOVI** (Gemini) yang benar-benar membaca dan menulis ke database.

> **Baca dulu bagian "Yang belum teruji" di bawah.** Aku jujur soal apa yang sudah kucoba di sini dan apa yang baru bisa dibuktikan setelah kamu menjalankannya dengan akun/HP aslimu.

---

## 0. Mode OFFLINE (bawaan sejak versi ini)

Aplikasi sekarang berjalan **tanpa server dan tanpa hosting**. Semua logika server (jadwal, keuangan, notifikasi, akademik, 18 fungsi asisten) sudah dipindahkan ke `frontend/local/`, dan datamu disimpan di HP (IndexedDB), termasuk foto jurnal.

- Jadwal, kalender, jurnal, keuangan, target, akademik, dan notifikasi: **jalan tanpa internet**.
- Chat dengan NOVI: **butuh internet** dan kunci API Gemini milikmu sendiri. Isi di **Pengaturan → Asisten Gemini**. Kunci hanya disimpan di HP, dan pesanmu dikirim langsung dari HP ke Google.
- **Cadangan itu penting.** Data hanya ada di HP. Kalau aplikasi dihapus atau datanya dibersihkan lewat pengaturan Android, data hilang. Pakai **Pengaturan → Unduh cadangan** secara berkala (file ini berisi foto juga, tapi tidak berisi kunci Gemini).
- Satu HP = satu data. Tidak ada sinkron antar perangkat; untuk pindah HP pakai cadangan lalu "Pulihkan dari file".

Mode server lama (bagian 2-4) tetap ada dan tetap berfungsi: ubah `mode: 'local'` menjadi `mode: 'server'` di `frontend/config.js`.

Uji otomatis mode offline: `node tests/offline/parity.test.js` (hasil hitungan sama dengan Python) dan `python tests/offline/e2e_offline.py` (Chrome sungguhan, tanpa backend, Gemini dipalsukan). Data pembanding dibuat ulang dengan `python tests/offline/gen_parity.py`.

## 1. Isi paket

```
backend/        server FastAPI (database, 17+1 fungsi Gemini, kalender, keuangan, notifikasi)
frontend/       tampilan (HTML/CSS/JS biasa, tanpa build) + Fabric.js, Chart.js, jsPDF
frontend/local/ mesin offline di dalam aplikasi (penyimpanan, jadwal, keuangan, asisten)
tests/          tes otomatis (pytest) dan tes browser (Playwright)
android-assets/ suara notifikasi
scripts/        penyiap proyek Android
.github/        workflow pembuat APK otomatis
.env.example    daftar pengaturan (salin menjadi .env)
Dockerfile, render.yaml, firestore.rules, capacitor.config.json, package.json
```

## 2. Menjalankan di komputer (5 menit)

1. Pasang **Python 3.11+** (python.org).
2. Buka terminal di folder ini, lalu:
   ```
   pip install -r requirements.txt
   copy .env.example .env        (Mac/Linux: cp .env.example .env)
   ```
3. Buka file `.env` dengan Notepad, isi:
   - `GEMINI_API_KEY=` kunci dari https://aistudio.google.com/apikey
   - `NOVA_PASSCODE=` kode sandi pilihanmu (wajib kalau nanti dipasang di internet)
   - `NOVA_SECRET=` ketik teks acak panjang apa saja
4. Jalankan: `uvicorn backend.main:app --port 8000`
5. Buka **http://localhost:8000**. Tanpa Firebase, data tersimpan di `data/nova.db` (SQLite) di komputermu.

Di **Pengaturan** ada tombol **Tes koneksi Gemini** untuk memastikan kuncinya benar.

> Kunci Gemini **hanya** ada di server (`.env`). Tidak pernah dikirim ke browser atau aplikasi.

## 3. Firebase (opsional, tapi **wajib** kalau server di hosting gratis)

Server bisa memakai Firebase Firestore (data) dan Firebase Storage (gambar jurnal) alih-alih SQLite lokal.

1. Buat proyek di https://console.firebase.google.com → **Build → Firestore Database → Create** (mode produksi).
2. **Build → Storage → Get started** (catat nama bucket, mis. `nova-123.appspot.com`).
3. **Project settings → Service accounts → Generate new private key** → file JSON terunduh.
4. Di `.env` isi `FIREBASE_CREDENTIALS=` dengan **path file JSON** itu (atau isi JSON satu baris) dan `FIREBASE_STORAGE_BUCKET=`.
5. Salin isi `firestore.rules` ke tab **Rules** di Firestore. Server memakai kunci admin, jadi aplikasi/browser tidak perlu (dan tidak boleh) mengakses Firestore langsung.

Koleksi yang dipakai: `users, tasks, events, goals, journal_entries, journal_pages, journal_assets, income_transactions, expense_transactions, budgets, savings_goals, wishlists, reward_history, subjects, examinations, study_sessions, conversations, messages, notification_settings`. Gambar jurnal disimpan di Storage, bukan di dokumen Firestore.

## 4. Memasang server di internet (supaya aplikasi HP bisa terhubung)

Contoh: **Render.com** (ada `render.yaml` dan `Dockerfile`).

1. Unggah folder ini ke repositori GitHub **privat** (`.env` tidak ikut karena ada di `.gitignore`).
2. Di Render: **New → Blueprint** → pilih repositori. Isi `GEMINI_API_KEY`, `NOVA_PASSCODE`, dan (disarankan) `FIREBASE_CREDENTIALS` + `FIREBASE_STORAGE_BUCKET` di dashboard.
3. Catat alamatnya, mis. `https://nova-kamu.onrender.com`.

⚠️ **Disk hosting gratis bersifat sementara.** Tanpa Firebase, data SQLite & gambar bisa hilang saat server di-restart. Pakai Firebase, atau hosting dengan disk permanen.
⚠️ Hosting gratis "tertidur" saat sepi: buka pertama bisa lambat ±1 menit.

## 5. Membuat aplikasi Android (APK)

### Cara A — tanpa memasang apa pun (GitHub Actions)
1. Unggah proyek ke GitHub.
2. Tab **Actions → Bangun APK Android → Run workflow**.
3. Tunggu ±10 menit, unduh artefak **NOVA-debug-apk**, ekstrak, kirim `app-debug.apk` ke HP, dan pasang (izinkan "pasang dari sumber tidak dikenal").

### Cara B — di komputer
Butuh Node 22+ dan Android Studio (versi terbaru):
```
npm install
npm run android:add
npm run android:open      # lalu Build → Build APK di Android Studio
```
Setelah mengubah isi `frontend/`: `npm run android:sync`.

### Pertama kali dibuka di HP
1. Masukkan **alamat server** (langkah 4) dan kode sandi.
2. **Pengaturan → Izinkan notifikasi**, lalu **Alarm tepat waktu** (Android 12+ membuka layar pengaturan; aktifkan untuk NOVA).
3. Tekan **Simpan & sinkronkan**, lalu **Kirim tes** (muncul dalam 5 detik).

Ini APK *debug* untuk pemakaian pribadi. Untuk Play Store perlu tanda tangan rilis (di luar cakupan paket ini).

## 6. Fitur dan letaknya

| Menu | Isi |
|---|---|
| **Beranda** | sapaan + NOVI, jadwal hari ini, target hari ini & besok, ringkasan keuangan, jurnal hari ini, kegiatan mendatang, hitung mundur ujian |
| **Kalender** | bulan/minggu/hari, kegiatan (bisa berulang), tanggal otomatis tersorot dari data: sekolah=lavender, bimbel=biru, ujian=pink, pribadi=kuning, tenggat=merah lembut, titik hijau=ada jurnal, lencana angka=jumlah item. Klik tanggal → panel harian |
| **Jurnal** | kanvas Fabric.js: teks (font, ukuran, tebal/miring/garis bawah, warna), pena/pensil/stabilo, penghapus coretan, foto (pilih/seret/tempel), stiker, bentuk, selotip washi, latar, geser/ubah ukuran/putar objek, urungkan/ulangi, banyak halaman, simpan otomatis, cari (tanggal/judul/isi teks), ekspor PNG & PDF |
| **Keuangan** | pemasukan/pengeluaran (7 kategori), budget bulanan (tabungan + fleksibel), tabungan bertarget, **My Little Reward** (wishlist + penilaian NOVI berdasarkan saldo/budget/target tabungan, pencapaian kecil, riwayat), grafik & rekap |
| **Target** | target + tugas hari ini & besok, progres, prioritas, tenggat, review akhir hari, pindahkan yang belum selesai ke besok |
| **Akademik** | hitung mundur ujian (30 Nov–12 Des 2026), jadwal ujian XII-4 SB, progres mapel, PR, rencana belajar realistis, timer belajar, statistik, bimbel, kartu "Kampus impian" |
| **Insight** | grafik dari data nyata: rencana vs selesai, menit belajar, pengeluaran, beban hari ke depan |
| **Pengaturan** | profil, notifikasi, alamat server, tes Gemini, cadangan/pulihkan data |

### Fungsi yang dipanggil Gemini
`create_task, update_task, delete_task, create_event, get_schedule, get_calendar_events, add_income, add_expense, get_financial_summary, create_budget, create_journal_entry, update_journal_entry, create_goal, complete_goal, create_study_plan, evaluate_reward, get_daily_recap` (+ `list_tasks`).

Aturan yang dijaga di kode, bukan hanya di prompt:
- Pesan sukses ("Done! …") hanya muncul setelah fungsi mengembalikan `ok: true`; kartu hijau di chat dibuat dari hasil database, bukan dari ucapan model.
- Hapus tugas dan rencana belajar **minta konfirmasi** dulu (`confirmed=true` baru menulis).
- Jadwal bentrok **tidak disimpan** sampai kamu setuju.
- Data divalidasi (tanggal, jam, nominal bilangan bulat positif, kategori valid).
- Tidak ada angka keuangan atau jadwal bawaan: kalau belum ada data, tampilannya kosong dan NOVI diminta jujur.

## 7. Jadwal sekolah & roster ujian — perlu kamu isi

File jadwal pelajaran dan roster ujian yang disebut di brief **tidak terlampir** di percakapan, jadi aku tidak mengarang isinya. Yang sudah terisi hanya fakta dari brief:
- Bimbel: Senin & Rabu 17:15–18:45, Jumat 16:00–19:15 WIB (berulang).
- Periode ujian 30 Nov – 12 Des 2026 (penanda saja).

Isi jadwal ujian per mapel lewat **Akademik → Tempel daftar** (format `2026-11-30 08:00-09:30 Akuntansi`, hanya kelas **XII-4 SB**, bukan XII AB). Semua masuk sebagai *belum terverifikasi* dan pengingatnya ikut menandai itu, sampai kamu mencentangnya.

## 8. Yang belum teruji (jujur)

Sudah diuji nyata di sini: backend (35 tes), alur browser desktop & tampilan HP (Chrome headless), login kode sandi, simpan/muat ulang data, pembuatan proyek Android + izin.

**Belum bisa kuuji, dan baru terbukti setelah kamu mencobanya:**
- **Gemini sungguhan.** Format permintaan sudah dicocokkan dengan dokumentasi resmi (termasuk `thoughtSignature` dikembalikan utuh), dan alur fungsinya diuji dengan Gemini tiruan. Tapi aku tidak punya kunci API. Pakai tombol **Tes koneksi Gemini**. Nama model cepat berganti; ubah `GEMINI_MODEL` kalau perlu.
- **Firestore & Storage sungguhan.** Logikanya diuji dengan Firestore tiruan di memori dan hasilnya sama dengan SQLite, tapi belum ke layanan Firebase asli.
- **Build APK dan notifikasi di HP.** Proyek Android berhasil dibuat dan izin ditambahkan, tapi tidak ada Android SDK di sini, jadi tidak ada APK yang dibangun dan tidak ada notifikasi yang kulihat bunyi di perangkat. Suara notifikasi (`nova_chime.wav`) dan ikon status dipasang lewat skrip; periksa saat tes pertama.
- **Stylus.** Penolakan telapak tangan (abaikan jari saat pena terdeteksi) ditulis tapi belum dicoba di tablet/HP berstylus. Sensitivitas tekanan tidak didukung.

**Batasan yang perlu kamu tahu:**
- Aplikasi **perlu server** untuk membaca/menyimpan data. Tanpa internet, notifikasi yang sudah terjadwal tetap bunyi (dijadwalkan lokal di HP), tapi perubahan data baru belum bisa disimpan.
- Android membatasi alarm hemat daya (Doze): notifikasi bisa tertunda dan yang berdekatan bisa digabung (batas sekitar 1 per 9 menit saat HP "tidur"). Android juga membatasi jumlah alarm terjadwal, jadi NOVA menjadwalkan maksimal 60 pengingat ke depan dan memperbaruinya tiap aplikasi dibuka. Mode Jangan Ganggu milik Android tetap dihormati (NOVA tidak menembusnya).
- **Penghapus** di jurnal menghapus satu goresan utuh, bukan sebagian goresan.
- Font Google (Mali, Zen Maru, dll.) dimuat dari internet; saat offline dipakai font bawaan HP.
- Satu pengguna, satu kode sandi. Belum ada akun ganda.
- Tema "Kampus impian" memakai ilustrasi buatan sendiri dan tidak mengaku berafiliasi dengan universitas mana pun.

## 9. Keamanan singkat
- `.env` jangan pernah diunggah/dibagikan. Kunci Gemini hanya di server.
- Kode sandi → token bertanda tangan (HMAC, 30 hari); percobaan salah dibatasi (5/menit).
- Unggahan hanya gambar (diperiksa isi file, maks 8 MB). Semua input divalidasi di server.
- Pakai HTTPS (Render otomatis). Isi `NOVA_PASSCODE` sebelum server bisa diakses publik.

## 10. Pengujian
Lihat **TESTING.md**.
