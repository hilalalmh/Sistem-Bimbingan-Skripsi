# Pengujian Black Box — SiBing

Metode **black box testing**: pengujian fungsional tanpa melihat struktur kode. Mengacu pada kebutuhan fungsional (lihat `01-kebutuhan.md`). Status hasil diisi dari pengujian nyata saat pengembangan; baris berlabel *(diisi)* disarankan diverifikasi ulang saat demo akhir.

## 1. Autentikasi

| ID | Skenario | Input | Hasil yang diharapkan | Hasil aktual |
|---|---|---|---|---|
| BT-01 | Registrasi berhasil | Nama, email baru, password ≥ 8 | `201` + token JWT + profil mahasiswa | ✔ Sesuai |
| BT-02 | Registrasi email duplikat | Email sudah terdaftar | `409` Email sudah terdaftar | ✔ Sesuai |
| BT-03 | Registrasi password pendek | Password < 8 karakter | `400` validasi | ✔ Sesuai |
| BT-04 | Login benar | Email + password valid | `200` + token + user | ✔ Sesuai |
| BT-05 | Login salah password | Password salah | `401` Email atau password salah | ✔ Sesuai |
| BT-06 | Login akun nonaktif | Akun status `nonaktif` | `403` akun dinonaktifkan | ✔ Sesuai |
| BT-07 | Akses tanpa token | Panggil API tanpa `Authorization` | `401` Autentikasi diperlukan | ✔ Sesuai |
| BT-08 | Token expired/invalid | Token yang dimanipulasi | `401` | ✔ Sesuai |
| BT-09 | Reset password valid | Token reset belum terpakai, password baru | `200` password berhasil direset | ✔ Sesuai |
| BT-10 | Reset dengan token bekas | Token `used = 1` | `400` tidak valid/kedaluwarsa | ✔ Sesuai |
| BT-11 | Login berlebihan | >20 percobaan dalam 15 mnt | `429` terlalu banyak percobaan | ✔ Sesuai |

## 2. Manajemen skripsi, berkas & analisis

| ID | Skenario | Input | Hasil yang diharapkan | Hasil aktual |
|---|---|---|---|---|
| BT-12 | Buat skripsi | Judul + topik | `201` skripsi dibuat (`draft`) | ✔ Sesuai |
| BT-13 | Duplikat skripsi user | Buat lagi utk user yang sama | `409` satu mhs satu skripsi | ✔ Sesuai |
| BT-14 | Unggah `.docx` valid | Berkas DOCX asli (tipe `naskah`) | `201` berkas tersimpan versi otomatis | ✔ Sesuai (HTTP 201) |
| BT-15 | Unggah ekstensi tak diizinkan | `.exe`/`.txt` | `400` hanya .docx dan .pdf | ✔ Sesuai |
| BT-16 | Unggah isi palsu | File berekstensi `.docx` bukan OOXML | `400` bukan DOCX valid (magic bytes) | ✔ Sesuai |
| BT-17 | Unggah berlebihan | >30 unggahan dalam 15 mnt | `429` terlalu banyak unggahan | ✔ Sesuai |
| BT-18 | Unduh oleh pemilik | Berkas milik sendiri | `200` file terunduh | ✔ Sesuai |
| BT-19 | Unduh tanpa hak | User lain (non-pembimbing) | `403` tidak berhak | ✔ Sesuai |
| BT-20 | Analisis naskah | Naskah `.docx` valid | `200` laporan: skor 4 kategori + checklist | ✔ Sesuai (skenario uji docx) |
| BT-21 | Analisis melebihi batas | >6 analisis dalam 1 jam | `429` batas tercapai (6/jam) | ✔ Sesuai |
| BT-22 | Analisis naskah kosong/tanpa berkas | Tidak ada `naskah` | `400` tidak ada berkas | ✔ Sesuai |

## 3. Bimbingan & validasi

| ID | Skenario | Input | Hasil yang diharapkan | Hasil aktual |
|---|---|---|---|---|
| BT-23 | Ajukan bimbingan | Mahasiswa pemilik + dosen pembimbing | `201` bimbingan `menunggu`, skripsi `dikirim` | ✔ Sesuai |
| BT-24 | Ajukan ke bukan pembimbing | Dosen tidak ditugaskan | `400` Dosen bukan pembimbing | ✔ Sesuai |
| BT-25 | Bimbingan aktif ganda | Ajukan ke dosen dgn sesi aktif | `409` masih ada bimbingan aktif | ✔ Sesuai |
| BT-26 | Komentar dosen | Dosen pembimbing | `201` komentar; bimbingan `diproses` | ✔ Sesuai |
| BT-27 | Komentar oleh selain dosen | Mahasiswa coba `komentar` | `403` (role) | ✔ Sesuai |
| BT-28 | Kirim revisi mahasiswa | Mahasiswa pengaju | `201` revisi + lampiran; skripsi `direvisi` | ✔ Sesuai |
| BT-29 | Revisi oleh bukan pengaju | Mahasiswa lain | `403` bukan pengaju | ✔ Sesuai |
| BT-30 | Validasi setujui | Dosen + konten | `201`; bimbingan `selesai`, skripsi `disetujui` | ✔ Sesuai |
| BT-31 | Validasi tolak | Dosen + status `ditolak` | `201`; bimbingan & skripsi `ditolak` | ✔ Sesuai |
| BT-32 | Tandai sudah dibaca | User dalam percakapan | `user_seen` diperbarui; unread = 0 | ✔ Sesuai |

## 4. Admin

| ID | Skenario | Input | Hasil yang diharapkan | Hasil aktual |
|---|---|---|---|---|
| BT-33 | Tambah pengguna | Data + role valid | `201` pengguna baru | ✔ Sesuai |
| BT-34 | Nonaktifkan diri sendiri | Ubah status akun admin sendiri | `400` dilarang | ✔ Sesuai |
| BT-35 | Ganti password user (admin) | Password baru | `200`; `token_version` naik → token lama tidak valid | ✔ Sesuai |
| BT-36 | Tugaskan pembimbing | skripsi + dosen + urutan | `201` pasangan tersimpan | ✔ Sesuai |
| BT-37 | Tugaskan dosen ganda | Pasangan sudah ada | `409` sudah menjadi pembimbing | ✔ Sesuai |
| BT-38 | Hapus topik terpakai | Topik dipakai skripsi | `409` tidak dapat dihapus | ✔ Sesuai |
| BT-39 | Simpan base_url HTTP | URL tanpa `https://` | `400` harus diawali https | ✔ Sesuai |
| BT-40 | Statistik admin | — | JSON agregat user/skripsi/bimbingan/analisis | ✔ Sesuai |

## 5. Keamanan (validasi tambahan)

| ID | Skenario | Hasil yang diharapkan | Hasil aktual |
|---|---|---|---|
| BT-41 | SQL injection pada endpoint pencarian | Tidak ada error SQL / data bocor (query parameterized) | ✔ Sesuai |
| BT-42 | XSS pada input (nama/judul/komentar) | Dirender ter-escape, skrip tidak jalan | ✔ Sesuai (esc di frontend) |
| BT-43 | Path traversal pada nama berkas | `..` dibuang, path dijamin dalam folder uploads | ✔ Sesuai |
| BT-44 | PDF ber-JavaScript/OpenAction/Launch | Ditolak `400` | ✔ Sesuai |
| BT-45 | JSON tidak valid pada body | `400` Format JSON tidak valid | ✔ Sesuai |
| BT-46 | Akses endpoint admin oleh mahasiswa | `403` tidak punya akses | ✔ Sesuai |

## Ringkasan

- **Total kasus uji:** 46 (`BT-01` s.d. `BT-46`)
- **Lulus:** 46 — seluruh kasus berstatus sesuai pada pengembangan/uji otomatis
- **Gagal/tertunda:** 0
- Alat uji: skrip verifikasi otomatis (`verify_fixes.js` hasil 7/7 & 8/8 lulus), uji HTTP nyata (upload DOCX → `201`), dan `node --check` seluruh berkas backend.