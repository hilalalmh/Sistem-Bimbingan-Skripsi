# Desain Antarmuka (Wireframe / Mockup) — SiBing

Perancangan antarmuka tiap halaman utama. Setiap wireframe digambarkan sebagai diagram kerangka (skeleton) tata letak; versi gambar PNG tersedia pada folder `docs/skripsi/mockup/`. Implementasi final memakai **Tailwind CSS** (responsive).

## 1. Halaman Login

```mermaid
flowchart TD
    A["Logo SiBing\nSistem Bimbingan Skripsi + AI\n"]:::c
    B["Form Login\n\nEmail — [ kotak input ]\nPassword — [ kotak input ]\n\n[ Tombol MASUK ]\n"]:::f
    C["Link: Lupa Password?  ·  Registrasi Akun"]:::c
    A --> B --> C
    classDef c fill:#ffffff,stroke:#94a3b8,color:#1e293b,stroke-width:1.5px
    classDef f fill:#f8fafc,stroke:#6366f1,color:#1e293b,stroke-width:1.5px
```

## 2. Dashboard Mahasiswa

```mermaid
flowchart TD
    NAV["Header: SiBing |  Beranda · Skripsi · Bimbingan   | {Nama User} Logout"]:::nav
    K["Kartu Ringkasan\n[ Skripsi Saya ] [ Bimbingan Aktif ] [ Skor AI Terakhir ]"]:::c
    S["Panel: Skripsi Saya\nJudul · status · nilai AI  —— (tombol: Buka Detail)"]:::p
    B["Panel: Bimbingan Terakhir\nSubjek · Dosen · status · badge belum dibaca  —— (tombol: Lihat Semua)"]:::p
    NAV --> K --> S --> B
    classDef nav fill:#4f46e5,stroke:#3730a3,color:#ffffff,stroke-width:1.5px
    classDef c fill:#ffffff,stroke:#94a3b8,color:#1e293b,stroke-width:1.5px
    classDef p fill:#f8fafc,stroke:#94a3b8,color:#1e293b,stroke-width:1.5px
```

## 3. Detail Skripsi & Analisis AI (Mahasiswa)

```mermaid
flowchart TD
    NAV["Header: SiBing |  Beranda · Skripsi · Bimbingan   | {Nama User} Logout"]:::nav
    T["Judul Skripsi · Topik · Status\nRingkasan\n—— (tombol: Unggah Berkas)"]:::p
    F["Daftar Berkas (versi terbaru)\nNama file · tipe · ukuran · versi   [ Unduh ] [ Analisis ]"]:::p
    A["Riwayat Analisis AI\nSkor overall + 4 kategori (ejaan, struktur, format, sitasi)\nRingkasan & checklist perbaikan"]:::c
    NAV --> T --> F --> A
    classDef nav fill:#4f46e5,stroke:#3730a3,color:#ffffff,stroke-width:1.5px
    classDef c fill:#ffffff,stroke:#94a3b8,color:#1e293b,stroke-width:1.5px
    classDef p fill:#f8fafc,stroke:#94a3b8,color:#1e293b,stroke-width:1.5px
```

## 4. Thread Bimbingan (Chat)

```mermaid
flowchart TD
    NAV["Header: Bimbingan — Subjek  |  Dosen / Mahasiswa\n（tombol: Balas / Unggah Revisi）"]:::nav
    M1["Pesan 1 (Mahasiswa)\npesan awal — waktu"]:::m
    D1["Pesan 2 (Dosen) — komentar\nwaktu"]:::d
    M2["Pesan 3 (Mahasiswa) + lampiran revisi\nwaktu"]:::m
    V["Validasi Dosen\n[ Setujui & Selesai ]  [ Perlu Perbaikan ]"]:::c
    NAV --> M1 --> D1 --> M2 --> V
    classDef nav fill:#4f46e5,stroke:#3730a3,color:#ffffff,stroke-width:1.5px
    classDef c fill:#ffffff,stroke:#6366f1,color:#1e293b,stroke-width:1.5px
    classDef m fill:#eef2ff,stroke:#94a3b8,color:#1e293b,stroke-width:1.5px
    classDef d fill:#f1f5f9,stroke:#94a3b8,color:#1e293b,stroke-width:1.5px
```

## 5. Dashboard & Daftar Bimbingan Dosen

```mermaid
flowchart TD
    NAV["Header: SiBing |  Beranda · Bimbingan & Validasi   | {Nama Dosen} Logout"]:::nav
    K["Kartu Ringkasan\n[ Mahasiswa Bimbingan ] [ Dalam Review ] [ Bimbingan Selesai ]"]:::c
    L["Daftar Bimbingan (filter status + cari)\nSubjek · Mahasiswa · status · skor AI  —— (tombol: Respon / Buka Detail)"]:::p
    NAV --> K --> L
    classDef nav fill:#4f46e5,stroke:#3730a3,color:#ffffff,stroke-width:1.5px
    classDef c fill:#ffffff,stroke:#94a3b8,color:#1e293b,stroke-width:1.5px
    classDef p fill:#f8fafc,stroke:#94a3b8,color:#1e293b,stroke-width:1.5px
```

## 6. Kelola Pengguna (Admin)

```mermaid
flowchart TD
    NAV["Sidebar Admin: Dashboard · Pengguna · Skripsi · Pembimbing · Konfigurasi   (Logout)"]:::nav
    TB["Baris aksi\n[ + Tambah Pengguna ]   Cari / filter role"]:::p
    T["Tabel Pengguna\nNama · Email · Role · NIM/NIP · Status   (Ubah · Nonaktifkan/Aktifkan)\n... paginasi ..."]:::c
    M["Modal: Form Pengguna\nNama · Email · Password · Role · NIM/NIP · Prodi\n（Simpan / Batal）"]:::m
    NAV --> TB --> T
    T -. terbuka -> M
    classDef nav fill:#4f46e5,stroke:#3730a3,color:#ffffff,stroke-width:1.5px
    classDef c fill:#ffffff,stroke:#94a3b8,color:#1e293b,stroke-width:1.5px
    classDef p fill:#f8fafc,stroke:#94a3b8,color:#1e293b,stroke-width:1.5px
    classDef m fill:#eef2ff,stroke:#6366f1,color:#1e293b,stroke-width:1.5px
```

## 7. Konfigurasi Sistem & API AI (Admin)

```mermaid
flowchart TD
    NAV["Sidebar Admin: Dashboard · Pengguna · Skripsi · Pembimbing · Konfigurasi   (Logout)"]:::nav
    G["Pengaturan Umum\nSite Name · Tahun Akademik Aktif · Batas Waktu Analisis (detik)\n（Simpan Pengaturan）"]:::p
    AI["Integrasi AI\nOpenAI (aktif, model, base_url https, API key)\nGemini (aktif, model, API key)\nLanguageTool (aktif, api_url, API key)\n（Simpan Integrasi AI）"]:::c
    MT["Master: Topik Skripsi  &  Tahun Akademik\n+tambah / ubah / hapus   (+tambah / aktifkan)"]:::p
    NAV --> G --> AI --> MT
    classDef nav fill:#4f46e5,stroke:#3730a3,color:#ffffff,stroke-width:1.5px
    classDef c fill:#ffffff,stroke:#94a3b8,color:#1e293b,stroke-width:1.5px
    classDef p fill:#f8fafc,stroke:#94a3b8,color:#1e293b,stroke-width:1.5px
```