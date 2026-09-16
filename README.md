# SiBing — Sistem Informasi Bimbingan Skripsi berbasis Web dengan Integrasi AI

Aplikasi web untuk menghubungkan **mahasiswa** dan **dosen pembimbing** secara terstruktur dan terdokumentasi, dilengkapi **analisis naskah otomatis (AI)** yang mengecek ejaan/grammar, struktur bab, format penulisan, serta konsistensi sitasi & daftar pustaka — sebelum mahasiswa bimbingan dengan dosen.

Alur inti: **upload dokumen → analisis AI (laporan checklist) → ajukan bimbingan → komentar/revisi dosen → revisi mahasiswa → validasi dosen**.

## Fitur

- **Autentikasi & keamanan**: login JWT (7 hari), hash bcrypt, rate-limiter (login/API/analisis), header keamanan (helmet), validasi ketat per peran di middleware.
- **Mahasiswa**: registrasi/login, upload `.docx`/`.pdf` (proposal/naskah/revisi), riwayat versi dokumen, hasil analisis AI bergaya checklist, ajukan bimbingan (tercegah duplikat aktif), unggah revisi, download catatan dosen, **notifikasi unread** untuk bimbingan baru & balasan dosen.
- **Dosen Pembimbing**: daftar mahasiswa bimbingan + **badge jumlah pesan belum dibaca**, baca naskah, lihat laporan AI sebagai bahan evaluasi awal, beri komentar/arahan, validasi (setujui) atau tolak revisi.
- **Admin**: kelola user (mahasiswa/dosen), penugasan pembimbing, tahun akademik, topik, batas analisis gratis, konfigurasi sistem, dan integrasi API AI (Gemini/OpenAI & LanguageTool).
- **Pencarian & paginasi**: daftar skripsi, users, dan bimbingan mendukung pencarian kata kunci, filter status, dan paginasi.
- **Lupa password**: halaman lupa & reset password, `user_seen` (pencatat baca status) — dirender sebagai halaman publik, email OTP/direct reset portabel ke SMTP.
- **AI Analisis Naskah**:
  - **Offline (default, tanpa kunci API)**: kamus ejaan tidak baku Indonesia, spasi ganda, kata berulang, tanda baca, struktur bab (BAB I–V, daftar isi/pustaka, abstrak), format (margin 4-4-3-3, line spacing, font), sitasi & daftar pustaka (konsistensi [n], jumlah entri, kebaruan referensi), plus metadata `.docx` (margin/spasi/font diekstrak langsung dari berkas).
  - **Gemini API / OpenAI API** (opsional): saran struktur/relevansi, dikonfigurasi di panel admin.
  - **LanguageTool API** (opsional): pemeriksaan ejaan/tata bahasa lebih dalam.
  - Laporan pasti berbentuk **checklist ringkas** (temuan + saran + skor 0–100 per kategori).

## Tech stack

| Layer | Teknologi |
| --- | --- |
| Frontend | HTML, CSS, JavaScript (TailwindCSS via CDN), responsif mobile |
| Backend | Node.js + Express |
| Database | MySQL / MariaDB (`mysql2`) — koneksi via `config/db.js`, skema auto-migrate idempoten |
| Auth | JWT (`jsonwebtoken`) + bcryptjs |
| Dokumen | `mammoth` (.docx), `pdf-parse` (.pdf), `jszip` (metadata casing) |
| AI | Analisis offline + Gemini/OpenAI + LanguageTool API |
| Lainnya | helmet, cors, express-rate-limit, multer (upload 25 MB) |

## Mulai cepat

Prasyarat: **Node.js ≥ 18** dan **MySQL/MariaDB** (lokal — mis. XAMPP).

1. Buat database & user MySQL (mis. DB `sibing`, user `sibing`):
   ```sql
   CREATE DATABASE sibing CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
   CREATE USER 'sibing'@'localhost' IDENTIFIED BY 'password-database';
   GRANT ALL PRIVILEGES ON sibing.* TO 'sibing'@'localhost';
   FLUSH PRIVILEGES;
   ```
2. Salin `.env.example` → `.env`, isi `JWT_SECRET` (generate: `openssl rand -hex 48`) & kredensial DB.
3. Jalankan:
   ```bash
   npm install
   npm start          # atau npm run dev (auto-restart saat berubah)
   ```
4. Buka `http://localhost:3000`. Tabel database dibuat otomatis di boot pertama; isi data awal (seed) bisa lewat `npm run seed`.

### Akun demo (password: `password123`)

| Peran | Email |
| --- | --- |
| Admin | `admin@sibing.id` |
| Dosen Pembimbing | `ahmad.fauzi@univ.ac.id` · `siti.nurhaliza@univ.ac.id` |
| Mahasiswa | `andi.pratama@univ.ac.id` · `budi.santoso@univ.ac.id` · `citra.dewi@univ.ac.id` |

Akun mahasiswa `budi` sudah punya skripsi + dokumen contoh + hasil analisis AI, siap dilihat.

## Struktur folder

```
config/db.js        koneksi MySQL + inisialisasi skema (idempoten)
db/schema.sql       skema database (MySQL/InnoDB)
db/seed.js          data awal + contoh dokumen .docx + analisis pertama
docs/ERD.md         diagram Entity-Relationship (Mermaid)
docs/use-case.md    use case diagram (Mahasiswa · Dosen · Admin)
docs/activity.md    activity diagram (analisis AI & alur bimbingan)
docs/sequence.md    sequence diagram (analisis AI & bimbingan/validasi)
docs/class-diagram.md  class diagram (arsitektur & model data)
docs/dfd.md         data flow diagram level 0 & 1
docs/skripsi/       dokumentasi pendukung skripsi (kebutuhan FR/NFR, wireframe,
                    alur penggunaan, pengujian black box & AI, kamus data,
                    deployment, jadwal penelitian)
middleware/auth.js  JWT (requireAuth, requireRole) + rate limiter
routes/             auth · skripsi · bimbingan · admin
services/
  documentParser.js ekstraksi teks + metadata .docx/.pdf
  aiAnalyzer.js     mesin analisis (offline + Gemini/OpenAI + LanguageTool)
  dictionaries.js   kamus kata tidak baku → baku Indonesia
public/             halaman HTML (login, register, admin, mahasiswa, dosen, forgot, reset)
uploads/            berkas dokumen (tidak di-commit, dibuat otomatis)
```

## API ringkas

```
POST /api/auth/register | login | GET /api/auth/me
POST /api/auth/forgot | /api/auth/reset            (lupa password, SMTP opsional)
GET  /api/skripsi                      (list, search, filter, paginasi)
POST /api/skripsi                      (buat)
GET  /api/skripsi/:id                  detail + files + analyses + pembimbing
POST /api/skripsi/:id/files            upload (multipart: file, file_type)
POST /api/skripsi/:id/analyze          jalankan analisis AI
GET  /api/skripsi/files/:id/download   (dengan otorisasi per peran)
GET  /api/bimbingan                    daftar (search, filter, paginasi; dosen +
                                        unread per bimbingan)
POST /api/bimbingan                    ajukan bimbingan (cegah duplikat aktif)
GET  /api/bimbingan/:id                detail + riwayat revisi
POST /api/bimbingan/:id/komentar       (dosen — pesan ke mahasiswa)
POST /api/bimbingan/:id/revisi         (mahasiswa, multipart + file)
POST /api/bimbingan/:id/validasi       (dosen: selesai|ditolak, pesan ≤ 5000)
PATCH /api/bimbingan/:id/seen          tandai sudah dibaca (user_seen)
GET  /api/admin/stats|users|config|topik|tahun-akademik|pembimbing
POST/PATCH/DELETE /api/admin/...       (kelola user, config, topik, pembimbing)
GET  /api/options                      topik & dosen aktif untuk form UI
```

## Keterangan keamanan

- Autentikasi JWT (7 hari) untuk semua endpoint terlindungi; hak akses per peran di-middleware. `JWT_SECRET` wajib diisi & tidak boleh lemah (daftar secret rentan ditolak).
- Password di-hash dengan bcrypt.
- Berkas dibatasi `.docx`/`.pdf`, maks 25 MB, disimpan di `uploads/` (tidak diekspos langsung; download lewat endpoint ber-otorisasi). Magic-bytes divalidasi saat upload.
- Rate limiting: login 20/15 mnt, API 100/15 mnt, analisis 6/jam per user (per instance proses).
- Semua konten teks dirender dengan escape HTML di sisi klien.
- AI & penilaian dosen dipisah: AI alat bantu awal, validasi akhir tetap dosen (audit trail lengkap).

## Deploy ke hosting (cPanel/JagoanHosting)

1. Upload seluruh file proyek (kecuali `node_modules`, `.env`, `uploads/`) ke `~/` atau subfolder, lalu `npm install --omit=dev` (atau via Terminal cPanel).
2. Buat database MySQL di cPanel (DB + user + grant), isi `.env`:
   ```
   PORT=8080
   NODE_ENV=production
   APP_URL=https://namadomain.com
   DB_HOST=localhost
   DB_USER=<user-dari-cpanel>
   DB_PASSWORD=<pass-dari-cpanel>
   DB_NAME=<nama-db-dari-cpanel>
   JWT_SECRET=<openssl rand -hex 48>
   ```
3. Mulai aplikasi: `node server.js` (jalankan terus-menerus via aplikasi Node.js di cPanel / PM2 bila tersedia), arahkan domain (mis. subdomain) lewat Rewrite untuk menjadikan `http://localhost:8080` sebagai backend.