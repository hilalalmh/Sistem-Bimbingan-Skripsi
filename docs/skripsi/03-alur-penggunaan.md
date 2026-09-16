# Alur Penggunaan (Skenario Pengujian) — SiBing

Dokumen ini menjelaskan alur penggunaan aplikasi per peran. Setiap langkah diberi **slot tangkapan layar** (`[ Screenshot 1 ]` dst.) yang diisi dari hasil demo aplikasi saat penyusunan laporan.

> Cara mengisi: jalankan aplikasi (lihat `07-deployment.md`), buka tiap halaman, dan tempel gambar pada kotak slot. Nomor slot merujuk daftar gambar di akhir bab.

---

## Skenario 1 — Mahasiswa: registrasi s.d. analisis naskah

| No | Langkah | Hasil yang diharapkan | Screenshot |
|---|---|---|---|
| 1 | Membuka halaman `/login` | Form login & link registrasi tampil | [ Screenshot 1 ] |
| 2 | Klik "Registrasi", isi nama/email/password/NIM/prodi | Akun dibuat, langsung login otomatis (JWT) | [ Screenshot 2 ] |
| 3 | Masuk dashboard mahasiswa | Kartu ringkasan & daftar skripsi tampil | [ Screenshot 3 ] |
| 4 | Klik "Buat Skripsi", isi judul + topik | Skripsi baru muncul di daftar (status `draft`) | [ Screenshot 4 ] |
| 5 | Klik "Unggah Berkas", pilih `.docx`, tipe `naskah` | Berkas tersimpan, versi otomatis = 1 | [ Screenshot 5 ] |
| 6 | Klik "Analisis" pada berkas | Proses selesai: skor overall & 4 kategori + checklist | [ Screenshot 6 ] |
| 7 | Buka riwayat analisis | Satu baris baru `selesai`, klik untuk detail laporan | [ Screenshot 7 ] |

## Skenario 2 — Mahasiswa: pengajuan bimbingan & revisi

| No | Langkah | Hasil yang diharapkan | Screenshot |
|---|---|---|---|
| 8 | Masuk tab "Bimbingan", klik "Ajukan Bimbingan" | Form: skripsi, dosen (pembimbing), subjek, pesan | [ Screenshot 8 ] |
| 9 | Kirim permintaan | Status bimbingan `menunggu`; dosen mendapat badge unread | [ Screenshot 9 ] |
| 10 | (Setelah dosen komentar) buka thread | Tampil pesan dosen; kotak balas & unggah revisi | [ Screenshot 10 ] |
| 11 | Unggah revisi + catatan | Pesan `revisi` baru dengan lampiran; status `diproses` | [ Screenshot 11 ] |
| 12 | (Setelah dosen validasi) lihat status | Bimbingan `selesai`, skripsi `disetujui` | [ Screenshot 12 ] |

## Skenario 3 — Dosen: menanggapi & memvalidasi

| No | Langkah | Hasil yang diharapkan | Screenshot |
|---|---|---|---|
| 13 | Login sebagai dosen | Dashboard: jumlah bab bimbingan, review, selesai | [ Screenshot 13 ] |
| 14 | Buka tab "Bimbingan & Validasi", lihat unread | Daftar bimbingan dengan badge belum dibaca | [ Screenshot 14 ] |
| 15 | Buka thread, klik "Respon", tulis komentar | Bimbingan → `diproses`, skripsi → `dalam_review` | [ Screenshot 15 ] |
| 16 | Buka revisi mahasiswa, klik "Validasi" | Dialog konfirmasi; bimbingan → `selesai` | [ Screenshot 16 ] |
| 17 | (Alternatif) klik "Perlu Perbaikan" | Bimbingan → `ditolak`, skripsi → `ditolak` | [ Screenshot 17 ] |
| 18 | Lihat skor AI pada daftar bimbingan | Nilai AI mahasiswa tampil untuk bahan diskusi | [ Screenshot 18 ] |

## Skenario 4 — Admin: pengelolaan sistem

| No | Langkah | Hasil yang diharapkan | Screenshot |
|---|---|---|---|
| 19 | Login sebagai admin | Dashboard statistik (user, skripsi, bimbingan, skor AI) | [ Screenshot 19 ] |
| 20 | Tab "Pengguna" → "Tambah Pengguna" | Pengguna baru muncul di tabel | [ Screenshot 20 ] |
| 21 | Ubah peran atau nonaktifkan pengguna | Token lama pengguna tidak berlaku lagi | [ Screenshot 21 ] |
| 22 | Tab "Pembimbing" → "Tugaskan Pembimbing" | Pasangan skripsi–dosen tersimpan (urutan ke) | [ Screenshot 22 ] |
| 23 | Tab "Konfigurasi" → isi integrasi AI | Pengaturan tersimpan; kunci tampil `***tersimpan***` | [ Screenshot 23 ] |
| 24 | Uji "Lupa Password" | (Bila SMTP diset) email reset terkirim | [ Screenshot 24 ] |

## Daftar slot gambar

> Nomor berikut disusun dari skenario di atas. Disarankan memberi caption: "Gambar X.1 — Halaman login", "Gambar X.2 — Dashboard mahasiswa", dst. sesuai urutan bab pada naskah skripsi.

| Slot | Isi |
|---|---|
| Screenshot 1–7 | Alur mahasiswa: login/registrasi → skripsi → unggah → analisis |
| Screenshot 8–12 | Alur bimbingan dari sisi mahasiswa |
| Screenshot 13–18 | Alur bimbingan dari sisi dosen |
| Screenshot 19–24 | Alur admin: kelola user, pembimbing, konfigurasi |