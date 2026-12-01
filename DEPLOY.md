# Runbook Deploy SiBing ke cPanel (JagoanHosting) via GitHub

Panduan praktis ini melengkapi `docs/skripsi/07-deployment.md` (spesifikasi).
Ganti semua placeholder `<...>` dengan nilai akun Anda.

Repo GitHub: `https://github.com/hilalalmh/Sistem-Bimbingan-Skripsi.git`

---

## 0. Cek dulu di cPanel (sebelum SSH)

| Yang dicek | Lokasi di cPanel | Catatan |
| --- | --- | --- |
| Versi Node | **Software → Setup Node.js App / Node.js Selector → Create Application → Node.js version** | Pilih **18.x / 20.x** (wajib ≥ 18) |
| Domain/subdomain | **Domains → Subdomains** | Mis. `sibing.namadomain.com`. Kalau belum ada, buat dulu |
| Akses SSH | **Advanced → SSH Access** | Pastikan user cPanel diizinkan; port default `22` |
| MySQL | **Databases → MySQL Databases** | Buat DB + user + `ALL PRIVILEGES`, catat kredensialnya |

Alternatif cek lewat SSH (setelah login):

```bash
node -v; npm -v          # versi Node/npm (jika sudah di PATH)
echo $HOME               # home directory, mis. /home/username
pwd
```

---

## 1. SSH ke hosting

Dari terminal (Windows: PowerShell / Git Bash):

```bash
ssh <user-cpanel>@<hosting-ip-or-domain>
# contoh: ssh username@ssh.namadomain.com
```

---

## 2. Clone dari GitHub (sinkron dengan repo)

```bash
cd ~
git clone https://github.com/hilalalmh/Sistem-Bimbingan-Skripsi.git sibing
cd ~/sibing
git status --short --branch      # harus: ## main...origin/main
```

> Kalau folder `sibing` sudah ada dan ingin **update** saja, lihat bagian **Update di kemudian hari** di bawah.

---

## 3. Pasang dependensi

```bash
node -v                          # pastikan ≥ 18
npm install --omit=dev
mkdir -p uploads && chmod 755 uploads
```

Jangan commit/upload `node_modules/`, `.env`, `uploads/` — sudah ada di `.gitignore`.

---

## 4. Buat file `.env` produksi

```bash
cd ~/sibing
openssl rand -hex 48             # salin hasilnya untuk JWT_SECRET
nano .env
```

Isi (sesuaikan):

```ini
PORT=8080
NODE_ENV=production
APP_URL=https://<domain>
DB_HOST=localhost
DB_PORT=3306
DB_USER=<user-db-cpanel>
DB_PASSWORD=<password-db-cpanel>
DB_NAME=<nama-db-cpanel>
JWT_SECRET=<hasil-openssl-rand-hex-48>
ALLOW_DEV_RESET_URL=0
CORS_ORIGIN=
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=0
SMTP_USER=
SMTP_PASS=
SMTP_FROM=SiBing <noreply@<domain>>
```

`Ctrl+O`, `Enter`, `Ctrl+X` untuk menyimpan. Jangan pernah memasukkan `.env` ke GitHub.

---

## 5. Daftarkan aplikasi Node di cPanel

Buka **Setup Node.js App / Node.js Selector → Create Application**:

| Field | Isi |
| --- | --- |
| Node.js version | 18.x / 20.x |
| Application mode | **Production** |
| Application root | `/home/<user-cpanel>/sibing` |
| Application URL | `<domain>` (subdomain yang sudah dibuat) |
| Application startup file | `server.js` |
| Port / Application port | **8080** |

> **Application root** harus path absolut hasil `cd ~/sibing && pwd`, mis. `/home/<user-cpanel>/sibing`.
> Jangan isi `~/sibing`, path relatif, atau `/home/<user-cpanel>/public_html` (kecuali memang clone ke sana).
> Pastikan `server.js` ada di folder tersebut: `ls ~/sibing/server.js`.
> Field **Application URL** berisi domain/subdomain — berbeda dengan Application root.

Klik **Create**, lalu **Restart/Start**. cPanel biasanya otomatis memasang reverse proxy domain → `127.0.0.1:8080`.

**Fallback kalau domain masih 502/404** (minta bantuan support hosting dulu sebelum manual):

```apache
# .htaccess di docroot domain/subdomain (hanya jika proxy otomatis tidak berfungsi)
RewriteEngine On
RewriteRule ^(.*)$ http://127.0.0.1:8080/$1 [P,L]
```

---

## 6. Verifikasi

```bash
curl -s http://127.0.0.1:8080/api/health
curl -s https://<domain>/api/health
# harapan: {"status":"ok","time":"..."}
```

Lalu buka `https://<domain>/` di browser. Cek log aplikasi lewat panel **Node.js Selector → Logs** atau `~/logs/`.

Data awal (opsional): dengan DB kosong, jalankan sekali `ALLOW_SEED=1 npm start` atau isi lewat UI register. Akun demo ada di `README.md`.

---

## 7. Update di kemudian hari (sinkron dari GitHub)

Setiap kali ada perubahan baru di GitHub:

```bash
cd ~/sibing
git pull --ff-only origin main
npm install --omit=dev
# restart lewat tombol Restart di Node.js Selector, atau:
# pm2 restart sibing   (jika memakai PM2)
curl -s https://<domain>/api/health
```

Alternatif PM2 (jika tersedia & diizinkan hosting):

```bash
npm install -g pm2
pm2 start server.js --name sibing
pm2 save
pm2 startup        # jalankan perintah yang muncul agar auto-start saat reboot
```

---

## Troubleshooting cepat

| Gejala | Cek |
| --- | --- |
| `EADDRINUSE` | Port 8080 dipakai proses lain → ganti `PORT` di `.env` & di Node.js Selector |
| 502 Bad Gateway | App belum jalan / port salah / startup file bukan `server.js` → Restart & cek log |
| DB connection refused | `DB_*` salah atau user belum di-grant ke DB di cPanel |
| Upload gagal | `chmod 755 ~/sibing/uploads` dan pastikan folder bukan di dalam `public_html` yang bisa diakses publik |
| `JWT_SECRET` error saat boot | Nilai < 32 karakter atau masih placeholder → generate ulang `openssl rand -hex 48` |
| Halaman reset password tidak/share link salah | `APP_URL` harus `https://<domain>` dan `ALLOW_DEV_RESET_URL` harus `0` |
