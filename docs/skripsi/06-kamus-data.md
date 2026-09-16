# Kamus Data — SiBing

Kamus data 12 tabel database (MySQL/MariaDB, InnoDB, `utf8mb4`). Kolom yang tidak tercantum pada `db/schema.sql` (mis. `users.token_version`, `user_seen`, `password_resets`) dibuat melalui migrasi idempoten di `config/db.js`.

## users — data pengguna

| Kolom | Tipe | Keterangan |
|---|---|---|
| id | INT UNSIGNED (PK, AI) | Identitas pengguna |
| name | VARCHAR(100), NOT NULL | Nama lengkap |
| email | VARCHAR(150), NOT NULL, UNIQUE | Email login (disimpan lowercase) |
| password | VARCHAR(100), NOT NULL | Hash bcrypt (cost 10) |
| role | ENUM('mahasiswa','dosen','admin'), NOT NULL | Peran pengguna |
| nim_nip | VARCHAR(50) | NIM (mahasiswa) / NIP (dosen) |
| prodi | VARCHAR(100) | Program studi |
| status | ENUM('aktif','nonaktif') DEFAULT 'aktif' | Status akun |
| token_version | INT DEFAULT 0 | Versi token (migrasi; pencabutan JWT saat ganti password/peran) |
| created_at | DATETIME | Waktu dibuat |

## topik — topik skripsi

| Kolom | Tipe | Keterangan |
|---|---|---|
| id | INT UNSIGNED (PK, AI) | Identitas topik |
| nama | VARCHAR(255), NOT NULL, UNIQUE | Nama topik |
| prodi | VARCHAR(100) | Program studi terkait |
| aktif | TINYINT(1) DEFAULT 1 | Topik muncul pada opsi form |
| created_at | DATETIME | Waktu dibuat |

## tahun_akademik — tahun akademik

| Kolom | Tipe | Keterangan |
|---|---|---|
| id | INT UNSIGNED (PK, AI) | Identitas |
| nama | VARCHAR(50), NOT NULL, UNIQUE | Mis. "2025/2026" |
| aktif | TINYINT(1) DEFAULT 0 | Hanya satu yang aktif |
| created_at | DATETIME | Waktu dibuat |

## skripsi — data skripsi

| Kolom | Tipe | Keterangan |
|---|---|---|
| id | INT UNSIGNED (PK, AI) | Identitas skripsi |
| user_id | INT UNSIGNED, NOT NULL, FK→users, UNIQUE | Pemilik (mahasiswa); satu mhs satu skripsi |
| judul | VARCHAR(255), NOT NULL | Judul skripsi |
| topik_id | INT UNSIGNED, FK→topik | Topik (opsional) |
| status | ENUM('draft','dikirim','dalam_review','direvisi','disetujui','ditolak') DEFAULT 'draft' | Status kemajuan |
| summary | TEXT | Ringkasan |
| created_at | DATETIME | Waktu dibuat |
| updated_at | DATETIME | Waktu diperbarui |

## pembimbing — penugasan dosen pembimbing

| Kolom | Tipe | Keterangan |
|---|---|---|
| id | INT UNSIGNED (PK, AI) | Identitas |
| skripsi_id | INT UNSIGNED, NOT NULL, FK→skripsi | Skripsi terkait |
| dosen_id | INT UNSIGNED, NOT NULL, FK→users | Dosen pembimbing |
| ke | INT DEFAULT 1 | Urutan pembimbing (UNIQUE bersama `skripsi_id`,`dosen_id`) |
| created_at | DATETIME | Waktu dibuat |

## files — berkas dokumen

| Kolom | Tipe | Keterangan |
|---|---|---|
| id | INT UNSIGNED (PK, AI) | Identitas berkas |
| skripsi_id | INT UNSIGNED, NOT NULL, FK→skripsi | Skripsi terkait |
| user_id | INT UNSIGNED, NOT NULL, FK→users | Pengunggah |
| version | INT DEFAULT 1 | Versi otomatis per `file_type` |
| file_type | ENUM('proposal','naskah','revisi') DEFAULT 'naskah' | Jenis dokumen |
| original_name | VARCHAR(255), NOT NULL | Nama asli (sanitasi saat unduh) |
| filename | VARCHAR(255), NOT NULL | Nama aman di server (unix-timestamp-heksa) |
| mime | VARCHAR(120) | MIME dari multer |
| size | INT UNSIGNED | Ukuran byte (maks. 25 MB) |
| uploaded_at | DATETIME | Waktu unggah |

## analyses — hasil analisis AI

| Kolom | Tipe | Keterangan |
|---|---|---|
| id | INT UNSIGNED (PK, AI) | Identitas analisis |
| file_id | INT UNSIGNED, NOT NULL, FK→files | Berkas yang dianalisis |
| skripsi_id | INT UNSIGNED, NOT NULL, FK→skripsi | Skripsi terkait |
| provider | ENUM('offline','openai','mixed') DEFAULT 'offline' | Mesin yang dipakai (openai = LLM, mixed = kombinasi) |
| status | ENUM('pending','processing','selesai','gagal') DEFAULT 'pending' | Status pengerjaan |
| overall | INT | Skor keseluruhan 0–100 |
| grammar | INT | Skor ejaan & tata bahasa |
| structure | INT | Skor struktur bab |
| format | INT | Skor format penulisan |
| references | INT | Skor sitasi & daftar pustaka |
| summary | TEXT | Ringkasan (bahasa natural) |
| report_json | LONGTEXT | Laporan lengkap: metadata, kategori, checklist |
| error | TEXT | Pesan error bila `gagal` |
| created_at | DATETIME | Waktu dibuat |
| analyzed_at | DATETIME | Waktu selesai |

## bimbingan — sesi bimbingan

| Kolom | Tipe | Keterangan |
|---|---|---|
| id | INT UNSIGNED (PK, AI) | Identitas bimbingan |
| skripsi_id | INT UNSIGNED, NOT NULL, FK→skripsi | Skripsi |
| mahasiswa_id | INT UNSIGNED, NOT NULL, FK→users | Mahasiswa pengaju |
| dosen_id | INT UNSIGNED, NOT NULL, FK→users | Dosen pembimbing |
| subjek | VARCHAR(200), NOT NULL | Subjek permintaan |
| pesan | TEXT | Pesan awal |
| status | ENUM('menunggu','diproses','selesai','ditolak') DEFAULT 'menunggu' | Status sesi |
| created_at | DATETIME | Waktu dibuat |
| updated_at | DATETIME | Waktu diperbarui |

## revisi — pesan/komentar/validasi dalam bimbingan

| Kolom | Tipe | Keterangan |
|---|---|---|
| id | INT UNSIGNED (PK, AI) | Identitas pesan |
| bimbingan_id | INT UNSIGNED, NOT NULL, FK→bimbingan | Thread bimbingan |
| sender_id | INT UNSIGNED, NOT NULL, FK→users | Pengirim |
| sender_role | ENUM('mahasiswa','dosen'), NOT NULL | Peran pengirim |
| type | ENUM('komentar','revisi','validasi') DEFAULT 'komentar' | Jenis pesan |
| content | TEXT | Isi pesan/catatan |
| file_id | INT UNSIGNED, FK→files | Lampiran (untuk type `revisi`) |
| created_at | DATETIME | Waktu kirim |

## user_seen — penanda sudah dibaca (migrasi `EXTRA_DDL`)

| Kolom | Tipe | Keterangan |
|---|---|---|
| user_id | INT UNSIGNED (PK komposit + FK→users) | Pembaca |
| bimbingan_id | INT UNSIGNED (PK komposit + FK→bimbingan) | Thread yang dibaca |
| last_revisi_id | INT | Pesan terakhir yang sudah dibaca |
| updated_at | DATETIME | Waktu terakhir diperbarui |

## password_resets — token reset password (migrasi `EXTRA_DDL`)

| Kolom | Tipe | Keterangan |
|---|---|---|
| id | INT UNSIGNED (PK, AI) | Identitas |
| user_id | INT UNSIGNED, NOT NULL, FK→users | Pemilik token |
| token_hash | CHAR(64) | SHA-256 token (token asli tak disimpan) |
| expires_at | DATETIME | Kedaluwarsa (TTL 2 jam) |
| used | TINYINT(1) DEFAULT 0 | Satu kali pakai |
| created_at | DATETIME | Waktu dibuat |

## system_config — konfigurasi sistem (key-value)

| Kolom | Tipe | Keterangan |
|---|---|---|
| key | VARCHAR(100) (PK) | Nama pengaturan: `site_name`, `tahun_akademik`, `max_analysis_sec`, `openai_enabled/api_key/model/base_url`, `gemini_enabled/api_key/model`, `languagetool_enabled/api_url/api_key` |
| value | TEXT | Nilai (kunci API hanya ditampilkan sebagai `***tersimpan***`) |

## Indeks & relasi kunci

| Tabel | Indeks/Kunci utama |
|---|---|
| skripsi | UNIQUE `user_id`; FK user, topik |
| pembimbing | UNIQUE (`skripsi_id`,`dosen_id`) |
| files | KEY (`skripsi_id`, `file_type`) |
| analyses | KEY (`file_id`), KEY (`skripsi_id`) |
| bimbingan | KEY (`skripsi_id`), KEY (`dosen_id`), KEY (`mahasiswa_id`) |
| revisi | KEY (`bimbingan_id`) |