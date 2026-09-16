# ERD — SiBing (Sistem Informasi Bimbingan Skripsi)

Database: MySQL/MariaDB (InnoDB, utf8mb4).

```mermaid
erDiagram
    users ||--o| skripsi : "memiliki (pemilik)"
    topik |o--o{ skripsi : "dipilih"
    skripsi ||--o{ pembimbing : "ditugaskan"
    users |o--o{ pembimbing : "sebagai dosen"
    skripsi ||--o{ files : "mempunyai dokumen"
    users |o--o{ files : "mengunggah"
    files ||--o{ analyses : "dianalisis"
    skripsi ||--o{ analyses : "memiliki laporan"
    skripsi ||--o{ bimbingan : "memiliki alur"
    users |o--o{ bimbingan : "sebagai mahasiswa"
    users |o--o{ bimbingan : "sebagai dosen"
    bimbingan ||--o{ revisi : "berisi pesan"
    users |o--o{ revisi : "mengirim"
    files |o--o{ revisi : "dirujuk sebagai lampiran"
    users ||--o{ user_seen : "penanda baca"
    bimbingan ||--o{ user_seen : "dibaca"
    users ||--o{ password_resets : "permintaan reset"

    users {
        int id PK
        varchar name "100"
        varchar email "150, UNIQUE"
        varchar password "hash bcrypt"
        enum role "mahasiswa|dosen|admin"
        varchar nim_nip "50"
        varchar prodi "100"
        enum status "aktif|nonaktif"
        int token_version "untuk cabut JWT"
        datetime created_at
    }

    topik {
        int id PK
        varchar nama "255, UNIQUE"
        varchar prodi "100"
        tinyint aktif
        datetime created_at
    }

    tahun_akademik {
        int id PK
        varchar nama "50, UNIQUE"
        tinyint aktif
        datetime created_at
    }

    skripsi {
        int id PK
        int user_id FK "pemilik (mahasiswa)"
        varchar judul "255"
        int topik_id FK
        enum status "draft|dikirim|dalam_review|direvisi|disetujui|ditolak"
        text summary
        datetime created_at
        datetime updated_at
    }

    pembimbing {
        int id PK
        int skripsi_id FK
        int dosen_id FK "users.id"
        int ke "urutan pembimbing"
        datetime created_at
    }

    files {
        int id PK
        int skripsi_id FK
        int user_id FK "pengunggah"
        int version
        enum file_type "proposal|naskah|revisi"
        varchar original_name "255"
        varchar filename "255 (nama aman di server)"
        varchar mime "120"
        int size
        datetime uploaded_at
    }

    analyses {
        int id PK
        int file_id FK
        int skripsi_id FK
        enum provider "offline|openai|mixed"
        enum status "pending|processing|selesai|gagal"
        int overall
        int grammar
        int structure
        int format
        int ref_score "kolom `references`"
        text summary
        longtext report_json
        text error
        datetime created_at
        datetime analyzed_at
    }

    bimbingan {
        int id PK
        int skripsi_id FK
        int mahasiswa_id FK "users.id"
        int dosen_id FK "users.id"
        varchar subjek "200"
        text pesan "pesan awal"
        enum status "menunggu|diproses|selesai|ditolak"
        datetime created_at
        datetime updated_at
    }

    revisi {
        int id PK
        int bimbingan_id FK
        int sender_id FK "users.id"
        enum sender_role "mahasiswa|dosen"
        enum type "komentar|revisi|validasi"
        text content
        int file_id FK "lampiran opsional"
        datetime created_at
    }

    user_seen {
        int user_id FK "PK gabungan"
        int bimbingan_id FK "PK gabungan"
        int last_revisi_id "revisi terakhir dibaca"
        datetime updated_at
    }

    password_resets {
        int id PK
        int user_id FK
        char token_hash "64 (SHA-256)"
        datetime expires_at
        tinyint used
        datetime created_at
    }

    system_config {
        varchar key PK
        text value
    }
```

## Catatan relasi

| # | Relasi | Tipe | Keterangan |
| --- | --- | --- | --- |
| 1 | `users` → `skripsi` | 1 – 0..1 | satu mahasiswa maksimal satu skripsi (`UNIQUE user_id`) |
| 2 | `topik` → `skripsi` | 1 – 0..N | topik opsional |
| 3 | `skripsi` → `pembimbing` | 1 – N | dosen ditunjuk (ke-1, ke-2, …); pasangan skripsi+dosen `UNIQUE` |
| 4 | `skripsi` → `files` | 1 – N | dokumen proposal/naskah/revisi, bertingkat versi |
| 5 | `files` → `analyses` | 1 – N | hasil analisis AI per berkas |
| 6 | `skripsi` → `bimbingan` | 1 – N | satu skripsi bisa beberapa sesi bimbingan (bedakan dosen) |
| 7 | `bimbingan` → `revisi` | 1 – N | thread pesan/komentar/validasi |
| 8 | `revisi` → `files` | N – 0..1 | lampiran opsional |
| 9 | `users` × `bimbingan` → `user_seen` | M – N | penanda "sudah dibaca" per user per bimbingan (`last_revisi_id`) |
| 10 | `users` → `password_resets` | 1 – N | token reset TTL 2 jam, satu kali pakai |

## Nilai enum (status)

- **users.role**: `mahasiswa`, `dosen`, `admin`
- **users.status**: `aktif`, `nonaktif`
- **skripsi.status**: `draft`, `dikirim`, `dalam_review`, `direvisi`, `disetujui`, `ditolak`
- **bimbingan.status**: `menunggu`, `diproses`, `selesai`, `ditolak`
- **files.file_type**: `proposal`, `naskah`, `revisi`
- **analyses.provider**: `offline`, `openai`, `mixed`
- **analyses.status**: `pending`, `processing`, `selesai`, `gagal`
- **revisi.sender_role**: `mahasiswa`, `dosen`
- **revisi.type**: `komentar`, `revisi`, `validasi`

## Catatan

- `system_config` & `tahun_akademik` tidak berelasi langsung (tabel konfigurasi berdiri sendiri).
- `users.token_version` ditambahkan via migrasi idempoten di `config/db.js` (tidak ada di `db/schema.sql`).
- Tabel `user_seen` & `password_resets` dibuat via `EXTRA_DDL` di `config/db.js`.