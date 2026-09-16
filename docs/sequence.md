# Sequence Diagram — SiBing

## 1. Alur Analisis Naskah berbasis AI

```mermaid
sequenceDiagram
    autonumber
    actor MHS as Mahasiswa
    participant FE as Frontend (mahasiswa.html)
    participant API as API Skripsi
    participant DB as Database
    participant SVC as Service Analisis
    participant EXT as LanguageTool<br/>OpenAI / Gemini

    MHS->>FE: Klik "Analisis" pada berkas
    FE->>API: POST /api/skripsi/:id/analyze
    API->>API: Verifikasi JWT & kepemilikan skripsi<br/>cek batas 6x/jam
    API->>DB: INSERT analyses (status=processing)
    API->>SVC: analyzeDocument({text, meta, config})
    SVC->>SVC: Ekstrak teks & metadata berkas<br/>(mammoth / pdf-parse)
    SVC->>SVC: Pemeriksaan offline rule-based<br/>(grammar, struktur, format, sitasi)
    SVC->>EXT: LanguageTool / LLM (opsional)
    EXT-->>SVC: Temuan grammar & rekomendasi
    SVC-->>API: Laporan checklist + skor 4 kategori
    API->>DB: UPDATE analyses (status=selesai, skor, report_json)
    API-->>FE: JSON laporan analisis
    FE-->>MHS: Tampilkan skor & checklist ke user
```

## 2. Alur Bimbingan & Validasi

```mermaid
sequenceDiagram
    autonumber
    actor MHS as Mahasiswa
    actor DOS as Dosen Pembimbing
    participant API as API Bimbingan
    participant DB as Database

    MHS->>API: POST /api/bimbingan (ajukan, subjek, pesan)
    API->>DB: INSERT bimbingan (status=menunggu)<br/>INSERT revisi awal
    DB-->>API: id bimbingan
    API-->>MHS: 201 permintaan terkirim

    DOS->>API: GET /api/bimbingan (daftar + unread)
    API->>DB: SELECT bimbingan + hitung unread (user_seen)
    DB-->>API: daftar bimbingan
    API-->>DOS: Daftar permintaan bimbingan

    DOS->>API: POST /:id/komentar
    API->>DB: INSERT revisi (dosen, komentar)<br/>bimbingan=diproses, skripsi=dalam_review
    API-->>DOS: 201 komentar terkirim

    MHS->>API: POST /:id/revisi (+ berkas lampiran)
    API->>API: Cek kepemilikan & validasi berkas
    API->>DB: INSERT files (file_type=revisi)<br/>INSERT revisi (mahasiswa)<br/>bimbingan=diproses, skripsi=direvisi
    API-->>MHS: 201 revisi terkirim

    MHS->>API: POST /:id/seen
    API->>DB: UPSERT user_seen (last_revisi_id)
    API-->>MHS: ok

    DOS->>API: POST /:id/validasi (setujui / tolak)
    API->>DB: INSERT revisi (dosen, validasi)<br/>bimbingan=selesai/ditolak,<br/>skripsi=disetujui/ditolak
    API-->>DOS: 201 validasi berhasil
    API-->>MHS: Status bimbingan terbaru (polling)
```