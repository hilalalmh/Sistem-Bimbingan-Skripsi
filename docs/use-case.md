# Use Case Diagram — SiBing (Sistem Informasi Bimbingan Skripsi)

```mermaid
flowchart LR
    M[/"Mahasiswa"/]
    D[/"Dosen Pembimbing"/]
    A[/"Admin"/]
    S[/"Layanan AI Eksternal"/]

    subgraph UG1["Mahasiswa"]
        UC1["Registrasi Akun"]
        UC2["Login"]
        UC3["Kelola Skripsi"]
        UC4["Unggah Dokumen"]
        UC5["Analisis Naskah berbasis AI"]
        UC6["Lihat Laporan Hasil Analisis"]
        UC7["Ajukan Bimbingan"]
        UC8["Kirim Revisi & Komentar"]
    end

    subgraph UG2["Dosen Pembimbing"]
        UC9["Lihat Daftar Bimbingan"]
        UC10["Memberi Komentar"]
        UC11["Validasi Revisi"]
        UC12["Unduh Dokumen"]
        UC13["Lihat Skor Analisis AI"]
    end

    subgraph UG3["Admin"]
        UC14["Kelola Pengguna"]
        UC15["Tugaskan Pembimbing"]
        UC16["Kelola Topik"]
        UC17["Kelola Tahun Akademik"]
        UC18["Konfigurasi Sistem & API AI"]
        UC19["Monitoring Statistik"]
    end

    M --> UC1
    M --> UC2
    M --> UC3
    M --> UC4
    M --> UC5
    M --> UC6
    M --> UC7
    M --> UC8
    M --> UC12

    D --> UC2
    D --> UC9
    D --> UC10
    D --> UC11
    D --> UC12
    D --> UC13

    A --> UC2
    A --> UC14
    A --> UC15
    A --> UC16
    A --> UC17
    A --> UC18
    A --> UC19

    UC5 -. "merujuk" .-> S
```

## Deskripsi use case

| # | Use Case | Aktor | Deskripsi |
|---|---|---|---|
| 1 | Registrasi Akun | Mahasiswa | Mendaftarkan akun mahasiswa baru (nama, email, password, NIM, prodi). |
| 2 | Login | Semua | Masuk dengan email & password; token JWT (valid 7 hari, dapat dicabut via `token_version`). |
| 3 | Kelola Skripsi | Mahasiswa | Membuat skripsi (judul, topik opsional, ringkasan) — satu mahasiswa maksimal satu skripsi. |
| 4 | Unggah Dokumen | Mahasiswa, Admin | Mengunggah berkas proposal/naskah/revisi (.docx/.pdf, maks. 25 MB, tervalidasi magic bytes). |
| 5 | Analisis Naskah berbasis AI | Mahasiswa, Admin | Menjalankan analisis (maks. 6×/jam/user): offline rule-based + LanguageTool + LLM (OpenAI/Gemini) opsional; hasil skor 4 kategori & checklist. |
| 6 | Lihat Laporan Hasil Analisis | Mahasiswa, Dosen | Membaca skor (overall/grammar/structure/format/references), riwayat & checklist per versi. |
| 7 | Ajukan Bimbingan | Mahasiswa | Mengirim permintaan bimbingan ke pembimbing (status `menunggu`). |
| 8 | Kirim Revisi & Komentar | Mahasiswa | Mengunggah berkas revisi & menulis catatan pada thread bimbingan. |
| 9 | Lihat Daftar Bimbingan | Dosen | Melihat permintaan bimbingan (dengan jumlah pesan belum dibaca via `user_seen`). |
| 10 | Memberi Komentar | Dosen | Membalas thread; status bimbingan → `diproses`, skripsi → `dalam_review`. |
| 11 | Validasi Revisi | Dosen | Menyetujui (bimbingan `selesai`, skripsi `disetujui`) atau menolak (`ditolak`). |
| 12 | Unduh Dokumen | Mahasiswa, Dosen | Mengunduh berkas dengan cek hak akses (pemilik/pembimbing/admin). |
| 13 | Lihat Skor Analisis AI | Dosen | Melihat nilai AI mahasiswa sebagai bahan bimbingan. |
| 14 | Kelola Pengguna | Admin | CRUD pengguna, ubah peran/password (mereset semua token), aktif/nonaktif. |
| 15 | Tugaskan Pembimbing | Admin | Menetapkan dosen (urutan ke-1, ke-2, dst.) ke skripsi. |
| 16 | Kelola Topik | Admin | Tambah/ubah/hapus topik skripsi. |
| 17 | Kelola Tahun Akademik | Admin | Tambah & aktifkan tahun akademik berjalan. |
| 18 | Konfigurasi Sistem & API AI | Admin | Mengatur site name, batas waktu analisis, integrasi OpenAI/Gemini/LanguageTool (kunci di-mask `***tersimpan***`, base_url wajib HTTPS). |
| 19 | Monitoring Statistik | Admin | Melihat ringkasan user, skripsi, status bimbingan, rata-rata skor AI, aktivitas terbaru. |