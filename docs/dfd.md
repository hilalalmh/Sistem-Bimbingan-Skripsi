# Data Flow Diagram (DFD) — SiBing

> Catatan: Mermaid tidak memiliki notasi DFD standar (lingkaran/panah data). Diagram di bawah menggunakan simbol **flowchart** sebagai pendekatan visual: proses = kotak bergaris, entitas eksternal = shape trapesium, penyimpanan data = silinder (database), aliran = anak panah berlabel data.

## Level 0 (Konteks)

```mermaid
flowchart LR
    E1[/"Mahasiswa"/]
    E2[/"Dosen Pembimbing"/]
    E3[/"Admin"/]
    E4[/"Layanan AI<br/>LanguageTool · OpenAI · Gemini"/]
    E5[/"Email SMTP"/]

    P0(["1.0<br/>Sistem Informasi<br/>Bimbingan Skripsi"]) 

    E1 <-->|Data skripsi, dokumen, bimbingan, laporan analisis| P0
    E2 <-->|Data bimbingan, komentar, validasi, unduhan| P0
    E3 <-->|Data master, penugasan, konfigurasi, statistik| P0
    P0 <-->|Permintaan analisis & hasil grammar/LLM| E4
    P0 <-->|Permintaan reset password| E5
```

## Level 1

```mermaid
flowchart LR
    E1[/"Mahasiswa"/]
    E2[/"Dosen"/]
    E3[/"Admin"/]
    E4[/"Layanan AI"/]
    E5[/"Email SMTP"/]

    P0["1.0 Autentikasi"]
    P1["2.0 Kelola Skripsi & Dokumen"]
    P2["3.0 Analisis Naskah AI"]
    P3["4.0 Bimbingan & Validasi"]
    P4["5.0 Kelola Data Master & Konfigurasi"]
    P5["6.0 Monitoring Statistik"]

    D1[("D1 users")]
    D2[("D2 skripsi")]
    D3[("D3 files")]
    D4[("D4 analyses")]
    D5[("D5 bimbingan")]
    D6[("D6 revisi")]
    D7[("D7 topik")]
    D8[("D8 tahun_akademik")]
    D9[("D9 pembimbing")]
    D10[("D10 user_seen")]
    D11[("D11 password_resets")]
    D12[("D12 system_config")]

    E1 -->|registrasi, login, reset| P0
    E2 -->|login| P0
    E3 -->|login| P0
    P0 --> D1
    P0 --> D11
    P0 --> E5

    E1 -->|buat skripsi, unggah, unduh| P1
    E2 -->|unduh| P1
    E3 -->|lihat| P1
    P1 --> D1
    P1 --> D2
    P1 --> D3
    P1 --> D7

    E1 -->|jalankan analisis| P2
    P2 --> D3
    P2 --> D4
    P2 --> D12
    P2 <-->|teks & rekomendasi| E4

    E1 -->|ajukan, revisi, komentar, seen| P3
    E2 -->|komentar, validasi| P3
    E3 -->|kelola| P3
    P3 --> D2
    P3 --> D5
    P3 --> D6
    P3 --> D10
    P3 --> D3

    E3 -->|kelola user, topik, tahun, pembimbing, konfigurasi| P4
    P4 --> D1
    P4 --> D7
    P4 --> D8
    P4 --> D9
    P4 --> D2
    P4 --> D12

    E3 -->|lihat statistik| P5
    P5 --> D1
    P5 --> D2
    P5 --> D5
    P5 --> D4
```

## Keterangan proses

| Proses | Fungsi |
|---|---|
| 1.0 Autentikasi | Registrasi mahasiswa, login (JWT), cek status akun, lupa/reset password (token TTL 2 jam, satu kali pakai). |
| 2.0 Kelola Skripsi & Dokumen | Membuat skripsi, unggah berkas proposal/naskah/revisi (validasi isi & batas 25 MB, rate-limit), unduh dengan cek hak akses. |
| 3.0 Analisis Naskah AI | Ekstrak teks (mammoth/pdf-parse), pemeriksaan offline + LanguageTool + LLM opsional; hitung skor 4 kategori; simpan laporan checklist. |
| 4.0 Bimbingan & Validasi | Ajukan bimbingan, komentar, kirim revisi, validasi (setujui/tolak), penanda sudah-dibaca (`user_seen`). |
| 5.0 Kelola Data Master & Konfigurasi | CRUD user/topik/tahun akademik, penugasan pembimbing, konfigurasi sistem & API AI (kunci di-mask, base_url wajib HTTPS). |
| 6.0 Monitoring Statistik | Ringkasan jumlah user per peran, skripsi, status bimbingan, rata-rata skor AI, aktivitas bimbingan terkini. |