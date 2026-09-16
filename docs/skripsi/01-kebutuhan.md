# Kebutuhan Fungsional & Non-Fungsional — SiBing

## 1. Kebutuhan Fungsional (FR)

| Kode | Kebutuhan Fungsional | Aktor | Prioritas |
|---|---|---|---|
| FR-01 | Sistem menyediakan registrasi akun mahasiswa (nama, email, password, NIM/NIP, prodi). | Mahasiswa | Tinggi |
| FR-02 | Sistem menyediakan autentikasi login (JWT, TTL 7 hari, akun `nonaktif` ditolak). | Semua | Tinggi |
| FR-03 | Sistem menyediakan lupa/reset password via token (TTL 2 jam, satu kali pakai). | Semua | Sedang |
| FR-04 | Mahasiswa dapat membuat skripsi (judul, topik, ringkasan) — satu mahasiswa maksimal satu skripsi. | Mahasiswa | Tinggi |
| FR-05 | Sistem mengelola berkas dokumen (upload .docx/.pdf maks. 25 MB, penamaan aman, versi otomatis). | Mahasiswa, Admin | Tinggi |
| FR-06 | Sistem melindungi unduhan dokumen dengan hak akses (pemilik / pembimbing / admin). | Mahasiswa, Dosen | Tinggi |
| FR-07 | Sistem menjalankan analisis naskah berbasis AI (offline rule-based + LanguageTool + LLM OpenAI/Gemini opsional, maks. 6×/jam/user). | Mahasiswa | Tinggi |
| FR-08 | Sistem menampilkan laporan analisis: skor overall & 4 kategori (ejaan, struktur, format, sitasi) + checklist perbaikan. | Mahasiswa, Dosen | Tinggi |
| FR-09 | Mahasiswa dapat mengajukan bimbingan ke pembimbingnya (status `menunggu`). | Mahasiswa | Tinggi |
| FR-10 | Dosen dapat memberi komentar pada thread bimbingan (status → `diproses`). | Dosen | Tinggi |
| FR-11 | Mahasiswa dapat mengunggah revisi beserta lampiran (type `revisi`). | Mahasiswa | Tinggi |
| FR-12 | Dosen dapat memvalidasi revisi: setujui (bimbingan `selesai`) atau tolak (`ditolak`). | Dosen | Tinggi |
| FR-13 | Sistem mencatat penanda "sudah dibaca" (`user_seen`) dan menampilkan jumlah pesan belum dibaca. | Semua | Sedang |
| FR-14 | Admin dapat mengelola pengguna (tambah, ubah, aktif/nonaktif, reset password) — ganti password/peran mencabut token lama. | Admin | Tinggi |
| FR-15 | Admin dapat menugaskan dosen pembimbing ke skripsi (urutan ke-1, ke-2, dst.). | Admin | Tinggi |
| FR-16 | Admin dapat mengelola topik dan tahun akademik (aktif). | Admin | Sedang |
| FR-17 | Admin dapat mengonfigurasi sistem & API AI (OpenAI/Gemini/LanguageTool; kunci di-mask; base_url wajib HTTPS). | Admin | Sedang |
| FR-18 | Admin dapat melihat statistik & monitoring (jumlah user, skripsi, bimbingan, rata-rata skor AI). | Admin | Sedang |
| FR-19 | Sistem memberikan email reset password bila SMTP dikonfigurasi (opsional). | Sistem | Rendah |

## 2. Kebutuhan Non-Fungsional (NFR)

| Kode | Jenis | Kebutuhan | Indikator / Parameter |
|---|---|---|---|
| NFR-01 | Keamanan | Password disimpan hash bcrypt (cost 10); token JWT HS256 dengan `token_version` untuk pencabutan. | Tidak ada password plaintext; token tidak berlaku kembali setelah ganti password. |
| NFR-02 | Keamanan | Seluruh query database menggunakan parameter binding (cegah SQL Injection). | Audit kode: 0 query string tanpa parameter untuk input pengguna. |
| NFR-03 | Keamanan | Rate limiting pada login, registrasi, dan unggah. | Login 20/15 mnt per IP; auth 100/15 mnt; upload 30/15 mnt per user. |
| NFR-04 | Keamanan | Validasi isi berkas (magic bytes), ukuran maks. 25 MB, dan penamaan file aman (anti path-traversal). | Hanya .docx/.pdf valid; PDF ber-JavaScript/OpenAction/Launch ditolak. |
| NFR-05 | Keamanan | Sanitasi output (XSS) pada semua data yang dirender frontend. | `esc()` menangani `<`, `>`, `"`, `'`, `/`, backtick. |
| NFR-06 | Kinerja | Respons API analisis offline terbatas dalam waktu wajar. | Pemeriksaan offline selesai dalam hitungan detik; batas teks LLM 60.000 karakter. |
| NFR-07 | Kinerja | Batas konsumsi API eksternal berbiaya. | Maks. 6 analisis/jam/user; timeout HTTP 10–30 detik per layanan. |
| NFR-08 | Ketersediaan | Endpoint kesehatan (`/api/health`) dan graceful shutdown. | Uptime terpantau; proses berhenti & tutup koneksi DB dengan benar. |
| NFR-09 | Portabilitas | Berjalan di Node.js ≥ 18, MySQL/MariaDB 5.7+, cPanel (spesifikasi standard). | `npm install` + konfigurasi `.env` cukup untuk berjalan. |
| NFR-10 | Kegunaan | Antarmuka responsif (Tailwind CSS). | Dapat digunakan pada perangkat mobile/desktop. |
| NFR-11 | Batasan Teknis | Format dokumen yang dianalisis. | Hanya `.docx` dan `.pdf`. |
| NFR-12 | Kerahasiaan | Kunci API AI tidak boleh tampil penuh. | Tampil sebagai `***tersimpan***` pada API konfigurasi. |
| NFR-13 | Keandalan | Penanganan kesalahan terpusat & pesan aman untuk user. | JSON 400 untuk input/badan tak valid; kesalahan server tidak membocorkan detail. |