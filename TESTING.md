# Pengujian NOVA 2.0

## Otomatis

```
python -m pytest -q                        # 35 tes backend (tanpa jaringan)
```
Isi: validasi data, CRUD, persistensi, bentrok jadwal, konfirmasi hapus, rencana belajar (maks 90 menit/sesi, tidak menabrak jadwal, maks 3 jam/hari), hitungan keuangan, verdict reward, kegiatan berulang, penyorotan kalender dari data, seed akademik (tanpa mengarang jadwal mapel), rencana notifikasi (ID stabil, tanpa dobel, pengaturan dihormati), login & throttle, unggah gambar (tolak non-gambar & >8 MB), ekspor/impor, alur function-calling dengan Gemini tiruan (pesan sukses hanya setelah DB ok; `ok:false` tampil jujur; `thoughtSignature` dikembalikan utuh), bentuk permintaan REST Gemini + cadangan model, serta logika Firestore dengan klien palsu.

Tes browser (Chrome headless + Playwright; `pip install playwright`):

```
rm -rf /tmp/nova-e2e && mkdir /tmp/nova-e2e
DATA_DIR=/tmp/nova-e2e uvicorn tests.e2e_server:app --port 8765 &        # Gemini diganti pemeran berbasis aturan
python tests/e2e_flow.py                                                  # 39 pemeriksaan alur desktop
mkdir -p /tmp/nova-e2e-auth; DATA_DIR=/tmp/nova-e2e-auth NOVA_PASSCODE=rahasia NOVA_SECRET=abc uvicorn tests.e2e_server:app --port 8766 &
python tests/e2e_auth_mobile.py                                           # login + tampilan HP
```
`tests/e2e_server.py` hanya untuk uji; jangan dipakai sebagai server asli.

## Hasil terakhir
- pytest: **35 lolos**
- e2e_flow: **39/39**, tanpa error konsol — tugas via modal, penolakan bentrok, sorotan kalender, hitungan keuangan, 3 grafik, penilaian reward, chat menulis ke DB, jurnal (teks, pena, stiker, foto terunggah, latar, undo/redo, halaman kedua, autosave, thumbnail, PNG, PDF), muat ulang tetap utuh, pencarian isi jurnal, target, impor ujian (baris salah ditolak), notifikasi ujian "belum terverifikasi", 4 grafik insight
- e2e_auth_mobile: **11/11** — login benar/salah/token palsu, bottom nav, laci asisten, chat di HP, tanpa scroll horizontal

## Uji manual yang harus kamu lakukan di perangkat asli

| # | Langkah | Yang diharapkan |
|---|---|---|
| 1 | Pengaturan → Tes koneksi Gemini | "Gemini tersambung (nama model)" |
| 2 | Chat: "tadi makan bakso 15 ribu" | kartu hijau "✓ Pengeluaran Rp15.000 · Makanan", tercatat di Keuangan |
| 3 | Chat: "besok jam 4 sore les kimia" lalu ulangi di jam yang bertabrakan | kedua kali: yang bentrok ditanya dulu, tidak langsung masuk |
| 4 | Chat: "hapus tugas les kimia" | NOVI minta konfirmasi dulu |
| 5 | Pengaturan → Kirim tes (di APK) | notifikasi muncul ±5 detik, ada suara & getar |
| 6 | Buat tugas berjam 2 menit dari sekarang, Simpan & sinkronkan, kunci layar | notifikasi "10 menit lagi"/sesuai pengaturan muncul saat layar mati |
| 7 | Mode pesawat, lalu tunggu pengingat yang sudah terjadwal | tetap bunyi (offline) |
| 8 | Jurnal: tulis dengan stylus, sentuh layar dengan telapak | goresan pena saja yang masuk |
| 9 | Jurnal: unggah foto, tutup aplikasi, buka lagi | foto masih ada |
| 10 | Jika memakai Firebase: tambah data, cek Console Firestore & Storage | dokumen & gambar muncul; restart server, data tetap ada |
| 11 | Akademik: Tempel daftar ujian XII-4 SB, centang verifikasi | notifikasi ujian tidak lagi bertanda "belum terverifikasi" |


## Mode offline (frontend/local)

Sudah dijalankan di sini:
- `node tests/offline/parity.test.js`: 47 kasus (kalender berulang, bentrok, keuangan, evaluasi pembelian, rencana notifikasi, ID notifikasi crc32, akademik, rencana belajar, rekap, pencarian judul) menghasilkan data yang sama persis dengan backend Python.
- `python tests/offline/e2e_offline.py`: Chrome sungguhan, hanya file statis. Mencakup semua halaman, simpan/ubah/tolak data, foto jurnal bertahan setelah aplikasi dibuka ulang, chat dengan Gemini terskrip (fungsi benar-benar menulis data, thoughtSignature dikembalikan), ekspor/impor, dan tidak ada permintaan jaringan selain ke Gemini.

**Belum teruji (butuh HP/akun aslimu):**
- Panggilan ke Gemini yang sebenarnya dari WebView Android (izin CORS dari Google, kunci API-mu, nama model yang tersedia untukmu). Di sini Gemini dipalsukan.
- Notifikasi di HP sungguhan, alarm tepat waktu, dan perilaku hemat baterai tiap merek.
- Tombol "Unduh cadangan" di dalam aplikasi Android (unduhan file dari WebView bisa berbeda dengan Chrome desktop).
- Menulis dengan stylus di HP, serta ketahanan data bila Android membersihkan penyimpanan saat memori penuh.
