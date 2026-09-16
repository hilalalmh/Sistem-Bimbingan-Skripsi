# Activity Diagram — SiBing

Dua alur inti yang digambarkan: (1) **Analisis Naskah berbasis AI** dan (2) **Alur Bimbingan & Validasi**.

## 1. Analisis Naskah berbasis AI

```mermaid
flowchart TD
    A1([Mulai]) --> A2[Mahasiswa membuka detail skripsi]
    A2 --> A3[Memilih berkas naskah]
    A3 --> A4[Klik Jalankan Analisis]
    A4 --> A5{Cek batas analisis<br/>maks 6x / jam per user}
    A5 -->|Melebihi| A6[Tolak: HTTP 429]
    A6 --> A7([Selesai])
    A5 -->|Tidak| A8{Cek kepemilikan &<br/>validasi isi berkas}
    A8 -->|Berkas palsu / akses ditolak| A9[Tolak: HTTP 400 / 403]
    A9 --> A7
    A8 -->|Valid| A10[Simpan status analisis: processing]
    A10 --> A11[Ekstrak teks & metadata<br/>mammoth / pdf-parse]
    A11 --> A12[Pemeriksaan offline rule-based:<br/>grammar, struktur bab, format, sitasi]
    A12 --> A13{LanguageTool aktif?}
    A13 -->|Ya| A14[Periksa grammar via LanguageTool]
    A13 -->|Tidak| A15{Konfig LLM aktif?}
    A14 --> A15
    A15 -->|Ya| A16[Rekap rekomendasi via<br/>OpenAI / Gemini opsional]
    A15 -->|Tidak| A17[Hitung skor per kategori dan overall]
    A16 --> A17
    A17 --> A18[Simpan laporan checklist & riwayat<br/>status: selesai]
    A18 --> A19[Tampilkan skor, ringkasan, dan checklist]
    A19 --> A7
```

## 2. Alur Bimbingan & Validasi

```mermaid
flowchart TD
    B1([Mulai]) --> B2[Mahasiswa memilih pembimbing<br/>dan mengajukan bimbingan]
    B2 --> B3[Simpan bimbingan status: menunggu<br/>skripsi status: dikirim]
    B3 --> B4[Dosen membuka daftar bimbingan<br/>melihat pesan belum dibaca]
    B4 --> B5{Dosen merespons?}
    B5 -->|Tolak| B6[Bimbingan status: ditolak<br/>skripsi status: ditolak]
    B6 --> B7([Selesai])
    B5 -->|Komentar / diproses| B8[Bimbingan status: diproses<br/>skripsi status: dalam_review]
    B8 --> B9[Mahasiswa mengunggah revisi<br/>beserta lampiran]
    B9 --> B10[Bimbingan status: diproses<br/>skripsi status: direvisi]
    B10 --> B11[Dosen melakukan validasi revisi]
    B11 --> B12{Terpenuhi?}
    B12 -->|Tidak| B13[Bimbingan status: ditolak<br/>skripsi status: ditolak]
    B13 --> B7
    B12 -->|Ya| B14[Bimbingan status: selesai<br/>skripsi status: disetujui]
    B14 --> B15[Sistem mencatat riwayat validasi<br/>dan penanda terbaca user_seen]
    B15 --> B7
```

## Keterangan status

| Entitas | Nilai status |
|---|---|
| `bimbingan` | `menunggu` → `diproses` → `selesai` / `ditolak` |
| `skripsi` | `draft` → `dikirim` → `dalam_review` → `direvisi` → `disetujui` / `ditolak` |
| `analyses` | `pending` → `processing` → `selesai` / `gagal` |
| `files.file_type` | `proposal` / `naskah` / `revisi` |