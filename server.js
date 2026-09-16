const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const { MulterError } = require('multer');
const { UploadError } = require('./middleware/upload');

require('dotenv').config();

const { getRow, getRows, runSql, initSchema, closeDb } = require('./config/db');
const authRoutes = require('./routes/auth');
const skripsiRoutes = require('./routes/skripsi');
const bimbinganRoutes = require('./routes/bimbingan');
const adminRoutes = require('./routes/admin');
const { requireAuth, authenticate } = require('./middleware/auth');
const { ah } = require('./middleware/async');
const { subscribe, unsubscribe } = require('./services/notifier');

const app = express();
const PORT = process.env.PORT || 3000;
const NODE_ENV = process.env.NODE_ENV || 'development';

// Percaya hanya loopback (127.0.0.1 / ::1) — aman dari spoofing,
// tetapi rate-limit berfungsi dengan benar saat di belakang Apache/cPanel lokal.
app.set('trust proxy', 'loopback');

// Tolak boot bila secret masih default/placeholder atau terlalu pendek
const badSecrets = ['dev-secret-change-me', 'Ubah-Ini-ke-secret-yang-kuat-di-produksi', 'generate-secret-with-openssl-rand-hex-48-and-put-in-env'];
const jwtSecret = process.env.JWT_SECRET || 'dev-secret-change-me';
if (badSecrets.includes(jwtSecret) || jwtSecret.length < 32) {
  console.error('[FATAL] JWT_SECRET wajib >= 32 karakter dan bukan placeholder. Set dengan: openssl rand -hex 48');
  process.exit(1);
}

// Inisialisasi database + seed bila kosong
// Seed otomatis hanya untuk pengembangan; di produksi harus eksplisit (ALLOW_SEED=1)
async function initDatabase() {
  await initSchema();
  // Bersihkan analisis yang macet 'processing' dari proses mati sebelumnya
  await runSql("UPDATE analyses SET status='gagal', error='Analisis terhenti (server restart)' WHERE status='processing'");
  const c = (await getRow('SELECT COUNT(*) AS c FROM users')).c;
  if (c === 0 && (NODE_ENV !== 'production' || process.env.ALLOW_SEED === '1')) {
    console.log('Database kosong, menjalankan seed...');
    await require('./db/seed').seed();
    console.log('Seed selesai.');
  }
}

// CORS: same-origin tidak butuh header; jika dideploy terpisah, set CORS_ORIGIN=comma,separated
app.use(cors({
  origin: NODE_ENV === 'production'
    ? (process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()) : false)
    : true,
}));
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '2mb' }));

// Health
app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

// Opsi umum (topik & daftar dosen) untuk form frontend
app.get('/api/options', requireAuth, ah(async (req, res) => {
  const topik = await getRows('SELECT * FROM topik WHERE aktif = 1 ORDER BY nama');
  const dosen = await getRows("SELECT id, name, nim_nip AS nip, prodi FROM users WHERE role='dosen' AND status='aktif' ORDER BY name");
  const tahun = await getRow('SELECT * FROM tahun_akademik WHERE aktif = 1 LIMIT 1');
  // Hanya site_name yang boleh keluar; jangan pernah melebarkan seluruh system_config (berisi kunci API!)
  const site = await getRow("SELECT value FROM system_config WHERE `key` = 'site_name'");
  res.json({ data: { topik, dosen, tahun, site_name: (site && site.value) || 'SiBing' } });
}));

app.use('/api/auth', authRoutes);
app.use('/api/skripsi', skripsiRoutes);
app.use('/api/bimbingan', bimbinganRoutes);
app.use('/api/admin', adminRoutes);

// Notifikasi real-time via SSE (EventSource memakai token pada query string)
app.get('/api/notifications/stream', (req, res) => {
  authenticate(req, { allowQueryToken: true }).then((ok) => {
    if (!ok) return res.status(401).end();
    const userId = req.user.id;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    res.write('retry: 5000\n: connected\n\n');
    subscribe(userId, res);
    req.on('close', () => unsubscribe(userId, res));
  }).catch(() => res.status(401).end());
});

// Static frontend
app.use(express.static(path.join(__dirname, 'public')));

// Fallback SPA-ish untuk halaman HTML
const publicPages = ['login', 'register', 'forgot', 'reset', 'mahasiswa', 'dosen', 'admin'];
for (const page of publicPages) {
  app.get(`/${page}`, (req, res) => res.sendFile(path.join(__dirname, 'public', `${page}.html`)));
}

app.get('/', (req, res) => {
  res.redirect('/login');
});

// 404 API
app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint tidak ditemukan' }));

// Error handler
app.use((err, req, res, next) => {
  if (err instanceof MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran berkas melebihi batas (maks. 25 MB)' : err.message;
    return res.status(400).json({ error: msg });
  }
  if (err instanceof UploadError) {
    return res.status(400).json({ error: err.message });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Format JSON tidak valid' });
  }
  console.error(err.stack || err.message || err);
  res.status(500).json({ error: 'Terjadi kesalahan di server.' });
});

async function bootstrap() {
  try {
    await initDatabase();
  } catch (e) {
    console.error('[FATAL] Gagal inisialisasi database:', e.message);
    process.exit(1);
  }

  const server = app.listen(PORT, () => {
    console.log(`SiBing berjalan di http://localhost:${PORT}`);
  });

  function shutdown(signal) {
    console.log(`\n${signal} diterima, menutup server...`);
    server.close(async () => {
      await closeDb();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  }
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled Rejection:', reason);
  });
}

bootstrap();