# Jadwal Penelitian — SiBing

Jadwal indikatif pelaksanaan penelitian per semester (disesuaikan dengan kalender akademik program studi).

> Catatan: karena sesi demo & hasil aplikasi sudah berjalan, jadwal ini merupakan **rekonstruksi/penyusunan babak** — sesuaikan periode aktual dengan aktivitas bimbingan.

## 1. Tabel jadwal (durasi 6 bulan — 1 semester)

| No | Tahap | Kegiatan | Rincian | Bulan ke- |
|---|---|---|---|---|
| 1 | Perencanaan | Identifikasi masalah | Studi literatur bimbingan skripsi & penulisan akademik; skema awal | 1 |
| 2 | Perencanaan | Analisis kebutuhan | Studi literatur sistem informasi & AI; kebutuhan fungsional/non-fungsional | 1–2 |
| 3 | Perencanaan | Perancangan & desain | ERD (11 tabel), use case, activity, sequence, class, DFD level 0–1, wireframe | 2 |
| 4 | Implementasi | Pengembangan basis | Autentikasi (JWT + registration/reset), CRUD skripsi & berkas | 2–3 |
| 5 | Implementasi | Modul analisis AI | Mesin offline rule-based; integrasi LanguageTool/OpenAI/Gemini; laporan checklist | 3–4 |
| 6 | Implementasi | Modul bimbingan | Ajukan/komentar/revisi/validasi; penanda dibaca (`user_seen`) | 3–4 |
| 7 | Implementasi | Modul admin | Pengguna, pembimbing, topik, tahun akademik, konfigurasi & statistik | 4 |
| 8 | Implementasi | Pengamanan & uji coba internal | Rate-limit, validasi berkas, sanitasi output/input, audit keamanan | 4–5 |
| 9 | Pengujian | Black box & fungsional | 46 kasus uji; skenario CRUD memenuhi kebutuhan fungsional | 5 |
| 10 | Pengujian | Pengujian AI | Uji deteksi ejaan/struktur/format/sitasi pada naskah sampel | 5 |
| 11 | Evaluasi | Evaluasi & perbaikan | Perbaikan temuan pengujian; penyempurnaan UI/UX | 5–6 |
| 12 | Dokumentasi | Penyusunan laporan | Penulisan bab, diagram, screenshot, revisi naskah skripsi | 6 |
| 13 | Dokumentasi | Sidang & revisi akhir | Presentasi, perbaikan setelah masukan penguji | 6–7 (lintas) |

## 2. Gantt ringkas

| Aktivitas | B1 | B2 | B3 | B4 | B5 | B6 |
|---|---|---|---|---|---|---|
| Studi literatur & analisis kebutuhan | ██ | ██ |  |  |  |  |
| Perancangan (ERD/UML/DFD/wireframe) |  | ██ | ██ |  |  |  |
| Pengembangan aplikasi |  | ██ | ██ | ██ |  |  |
| Integrasi & modul AI |  |  | ██ | ██ |  |  |
| Pengujian (black box & AI) |  |  |  | ██ | ██ |  |
| Evaluasi & perbaikan |  |  |  |  | ██ | ██ |
| Penyusunan laporan & sidang |  |  |  |  | ██ | ██ |

## 3. Metodologi ringkas (rekomendasi bab III)

- **Jenis penelitian:** penelitian terapan (applied) — pengembangan perangkat lunak dengan model **Waterfall** (analisis → perancangan → implementasi → pengujian). Modul AI dievaluasi dengan pengujian berbasis daftar periksa (checklist).
- **Data:** data hipotetis/demo (akun dosen, mahasiswa, dokumen naskah) untuk uji end-to-end; data konten gagasan dari literatur & dokumen bimbingan.
- **Teknik pengumpulan:** observasi alur bimbingan manual, studi literatur, dan uji fungsional (black box).
- **Teknik analisis:** pengujian kebutuhan fungsional (matriks kasus uji), evaluasi keluaran AI per kategori, dan penilaian keamanan (kerentanan umum: SQLi, XSS, otorisasi, upload).

> Sesuaikan nama instrumen, populasi/sampel, dan skema penulisan dengan pedoman kampus.