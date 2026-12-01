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

## 3. Aktifkan environment Node & pasang dependensi

Perintah `node`/`npm` **tidak otomatis ada di PATH SSH**. Ada dua cara:

**Cara A (paling mudah):** cPanel → **Setup Node.js App** → klik pensil pada aplikasi → tombol **Run NPM Install**.

**Cara B (SSH):** di halaman **Edit** aplikasi ada kotak perintah siap copy, bentuknya:

```bash
source /home/<user-cpanel>/nodevenv/sibing/20/bin/activate && cd /home/<user-cpanel>/sibing
which node && node -v            # harus /home/.../nodevenv/sibing/20/bin/node, versi >= 18
npm install --omit=dev
mkdir -p uploads && chmod 755 uploads
```

Angka `20` sesuaikan versi yang dipilih di panel. Prompt akan berubah jadi `(sibing:20)`. Kalau `which node` tetap kosong atau `/usr/bin/node`, activate belum berhasil — ulangi sebelum install.

Jangan commit/upload `node_modules/`, `.env`, `uploads/` — sudah ada di `.gitignore`. Node.js Selector menyimpan paket di virtual environment dan membuat symlink `node_modules` di folder aplikasi.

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

> **Application root**: ikuti format yang diterima panel — ada yang meminta path absolut hasil `cd ~/sibing && pwd`
> (mis. `/home/<user-cpanel>/sibing`), ada yang meminta relatif terhadap home (mis. `sibing`).
> Jangan pakai `~` atau `public_html`. Pastikan `ls ~/sibing/server.js` ada.
> **Application URL** berisi domain/subdomain — berbeda dengan Application root.

Klik **Create**, lalu **Restart/Start**. Aplikasi dijalankan oleh **Phusion Passenger**: Apache yang menerima request dan Passenger yang mengatur proses. Nilai `PORT=8080` di `.env` tidak dipakai untuk routing publik — Passenger meng-override port saat `app.listen()` dipanggil, jadi **tidak perlu** reverse proxy/`.htaccess` manual.

---

## 6. Verifikasi

```bash
curl -s https://<domain>/api/health
# harapan: {"status":"ok","time":"..."}
```

Jangan pakai `curl 127.0.0.1:8080` — dengan Passenger, port itu tidak dipakai untuk routing publik. Kalau belum ada domain, cek dari halaman **Node.js Selector → Logs**.

Lalu buka `https://<domain>/` di browser.

Data awal (opsional): di produksi seed mati default. Tambahkan `ALLOW_SEED=1` ke `.env` untuk **satu kali restart** saat DB masih kosong, lalu hapus lagi baris itu dan restart. Akun demo ada di `README.md`.

---

## 7. Update di kemudian hari (sinkron dari GitHub)

Setiap kali ada perubahan baru di GitHub:

```bash
cd ~/sibing
git pull --ff-only origin main
source /home/<user-cpanel>/nodevenv/sibing/20/bin/activate   # atau klik Run NPM Install di panel
npm install --omit=dev
curl -s https://<domain>/api/health
```

Lalu klik **Restart** di halaman aplikasi Node.js Selector. Tidak perlu PM2 — Passenger sudah mengelola proses & auto-restart.

---

## Troubleshooting cepat

| Gejala | Cek |
| --- | --- |
| `node: command not found` | Belum `source .../nodevenv/.../bin/activate`, atau pakai tombol **Run NPM Install** di panel |
| 503/502 | Startup file bukan `server.js`, `.env` belum ada, atau dependency belum terpasang → cek **Logs** & Restart |
| DB connection refused | `DB_*` salah atau user belum di-grant ke DB di cPanel |
| Upload gagal | `chmod 755 ~/sibing/uploads` dan pastikan folder bukan di dalam `public_html` yang bisa diakses publik |
| `JWT_SECRET` error saat boot | Nilai < 32 karakter atau masih placeholder → generate ulang `openssl rand -hex 48` |
| Halaman reset password tidak/share link salah | `APP_URL` harus `https://<domain>` dan `ALLOW_DEV_RESET_URL` harus `0` |
