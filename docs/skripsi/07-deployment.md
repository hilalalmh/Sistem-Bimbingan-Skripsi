# Spesifikasi Kebutuhan & Panduan Deployment — SiBing

## 1. Spesifikasi lingkungan

| Komponen | Kebutuhan |
|---|---|
| Runtime | Node.js **≥ 18** (diuji pada Node 18/20) |
| Database | MySQL **5.7+** atau **MariaDB 10.4+** (InnoDB, utf8mb4) |
| Web server | Berdiri sendiri (`app.listen`) atau di belakang Apache/Nginx (cPanel: **Apache** via ProxyPass/vhost) dengan **PORT 8080** |
| Dependensi | `express`, `mysql2`, `bcryptjs`, `jsonwebtoken`, `multer`, `mammoth`, `pdf-parse`, `jszip`, `helmet`, `cors`, `express-rate-limit`, `dotenv` (lihat `package.json`) |
| Penyimpanan berkas | Folder `uploads/` (dibuat otomatis; tidak ikut version control) |
| Sistem operasi | Linux (shared hosting), Windows, macOS |
| Kunci eksternal (opsional) | OpenAI API key, Gemini API key, LanguageTool (default `https://api.languagetool.org/v2/check`), SMTP untuk email reset |

## 2. Variabel lingkungan (`.env`)

| Variabel | Contoh | Keterangan |
|---|---|---|
| `PORT` | `8080` | Port app (cPanel: 8080) |
| `DB_HOST` | `localhost` | Host MySQL (cPanel: localhost) |
| `DB_USER` | `sibing_db` | User database cPanel |
| `DB_PASSWORD` | `••••` | Password database |
| `DB_NAME` | `sibing_db` | Nama database |
| `DB_PORT` | `3306` | Port MySQL |
| `JWT_SECRET` | `openssl rand -hex 48` | Wajib ≥ 32 karakter, bukan placeholder |
| `NODE_ENV` | `production` | `development` (default) / `production` |
| `APP_URL` | `https://sibing.universitas.ac.id` | Basis tautan reset password |
| `CORS_ORIGIN` | `https://fe.example.com` | Diperlukan bila frontend terpisah (comma-separated) |
| `ALLOW_SEED` | `1` | Seeder berjalan jika DB kosong (produksi harus eksplisit; default mati) |
| `ALLOW_DEV_RESET_URL` | (kosong) | `1` HANYA untuk development; di produksi biarkan kosong |
| `SMTP_HOST/PORT/USER/PASS/FROM` | (opsional) | Email reset password |

> Keamanan default produksi: **auto-seed mati** (perlu `ALLOW_SEED=1`), tautan reset dev mati, CORS ketat, `trust proxy = loopback`, `JWT_SECRET` divalidasi saat boot, DB wajib berhasil inisialisasi (force exit bila gagal).

## 3. Instalasi lokal (development)

```bash
# 1. Prasyarat: Node 18+, MySQL/MariaDB aktif
# 2. Clone / salin kode proyek
git clone .../Sistem-Bimbingan-Skripsi.git
cd Sistem-Bimbingan

# 3. Pasang dependensi
npm install

# 4. Siapkan variabel lingkungan
cp .env.example .env        # lalu isi DB_USER, DB_PASSWORD, DB_NAME, JWT_SECRET

# 5. Siapkan database (skema dibuat otomatis saat boot)
mysql -u root -p -e "CREATE DATABASE sibing CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;"

# 6. Jalankan (seed otomatis bila tabel kosong & NODE_ENV != production)
npm start                   # -> http://localhost:3000
```

Akun demo setelah seed: `admin@sibing.id` (admin), `ahmad.fauzi@univ.ac.id` / `siti.nurhaliza@univ.ac.id` (dosen), `andi.pratama@univ.ac.id` / `budi.santoso@univ.ac.id` / `citra.dewi@univ.ac.id` (mahasiswa) — semua password `password123`.

## 4. Deployment ke shared hosting cPanel (JagoanHosting)

| Langkah | Aksi |
|---|---|
| 1 | **Node.js Selector** pada cPanel → pilih versi Node ≥ 18 untuk subdomain/direktori (mis. `~/apps/sibing`). |
| 2 | Unggah kode (zip → Extract) atau `git clone` ke direktori aplikasi. |
| 3 | Jalankan `npm install --omit=dev` (via SSH) atau Terminal cPanel. |
| 4 | Buat database MySQL via **MySQL Databases** cPanel; catat user & password. |
| 5 | Buat `.env` — utamakan `PORT=8080`, `NODE_ENV=production`, `APP_URL=https://<domain>`, `DB_*` sesuai akun DB cPanel, `JWT_SECRET` acak ≥ 32 karakter. Pastikan **tidak** menyetel `ALLOW_DEV_RESET_URL=1`. |
| 6 | Jalankan app (background): `node server.js` di Terminal, atau konfigurasikan **setup Node.js App** cPanel dengan *App startup file* `server.js` dan port `8080`. |
| 7 | Arahkan domain/subdomain ke port 8080: tambahkan **reverse proxy/vhost** Apache dari `:80/:443` ke `127.0.0.1:8080` (via `.htaccess` `RewriteRule` atau pengaturan cPanel). |
| 8 | Pastikan `uploads/` memiliki izin tulis yang sesuai dan **bukan** dapat diakses browser (letakkan di luar `public_html` bila memungkinkan). |
| 9 | Buka `/api/health` — harus `{"status":"ok",...}`; lalu bikin database kosong + jalankan sekali dengan `ALLOW_SEED=1` bila ingin data demo, atau daftarkan user via UI. |
| 10 | Set validasi HTTPS penuh; sesuaikan `CORS_ORIGIN` bila frontend terpisah. |

### Checklist pra-produksi

- [ ] `JWT_SECRET` ≥ 32 karakter & bukan placeholder (`openssl rand -hex 48`).
- [ ] `NODE_ENV=production`; **tanpa** `ALLOW_DEV_RESET_URL=1`.
- [ ] `APP_URL` menggunakan `https://`.
- [ ] API AI dikonfigurasi dengan `base_url` `https://` (dipaksa sistem).
- [ ] Database hanya diakses user app (bukan `root`).
- [ ] `uploads/` tidak bisa diakses langsung dari browser.
- [ ] `/api/health` mengembalikan `ok`.
- [ ] Backup rutin database (`mysqldump`).

## 5. Operasional & perawatan

| Aktivitas | Perintah/keterangan |
|---|---|
| Menjalankan | `npm start` (atau setup Node.js cPanel) |
| Menuai analisis macet | Otomatis: `analyses` berstatus `processing` → `gagal` saat server boot ulang |
| Backup DB | `mysqldump -u USER -p DB > sibing-$(date +%F).sql` |
| Log | Stdout/stderr server (`~/.npm` / log cPanel) |
| Update kunci AI | UI Admin → Konfigurasi (kunci ditampilkan `***tersimpan***`) |
| Mencabut sesi pengguna | Admin ubah password/peran user → `token_version` naik → semua JWT lama mati |