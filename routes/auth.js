const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const { getRow, runSql } = require('../config/db');
const { sign, requireAuth, bumpTokenVersion } = require('../middleware/auth');
const { ah } = require('../middleware/async');

const router = express.Router();

// Batas percobaan login/registrasi per IP per 15 menit
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.' },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Terlalu banyak percobaan login. Coba lagi dalam 15 menit.' },
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id, name: u.name, email: u.email, role: u.role,
    nim_nip: u.nim_nip, prodi: u.prodi, status: u.status, created_at: u.created_at,
  };
}

router.post('/register', authLimiter, ah(async (req, res) => {
  try {
    const { name, email, password, nim_nip, prodi } = req.body || {};
    const cleanName = name ? String(name).trim() : '';
    if (!cleanName || !email || !password) {
      return res.status(400).json({ error: 'Nama, email, dan password wajib diisi' });
    }
    if (cleanName.length > 100) return res.status(400).json({ error: 'Nama terlalu panjang (maks. 100 karakter)' });
    if (String(email).length > 150 || !EMAIL_RE.test(String(email))) {
      return res.status(400).json({ error: 'Format email tidak valid' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password minimal 8 karakter' });
    }
    if (password.length > 72) {
      return res.status(400).json({ error: 'Password terlalu panjang (maks. 72 karakter)' });
    }
    const exists = await getRow('SELECT id FROM users WHERE email = ?', [String(email).toLowerCase()]);
    if (exists) return res.status(409).json({ error: 'Email sudah terdaftar' });

    const hash = await bcrypt.hash(password, 10);
    const info = await runSql(
      'INSERT INTO users (name, email, password, role, nim_nip, prodi) VALUES (?, ?, ?, ?, ?, ?)',
      [cleanName, String(email).toLowerCase(), hash, 'mahasiswa', nim_nip || null, prodi || null]
    );

    const user = await getRow('SELECT * FROM users WHERE id = ?', [info.insertId]);
    const token = sign({ id: user.id, role: user.role, name: user.name }, user.token_version);
    res.status(201).json({ token, user: publicUser(user) });
  } catch (e) {
    console.error('Registrasi gagal:', e.message);
    res.status(500).json({ error: 'Gagal melakukan registrasi.' });
  }
}));

router.post('/login', loginLimiter, ah(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email dan password wajib diisi' });
  const user = await getRow('SELECT * FROM users WHERE email = ?', [String(email).toLowerCase()]);
  // Samakan waktu respons (hindari user-enumeration via timing)
  const hash = user ? user.password : '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';
  const ok = await bcrypt.compare(password, hash);
  if (!user || !ok) {
    return res.status(401).json({ error: 'Email atau password salah' });
  }
  if (user.status === 'nonaktif') {
    return res.status(403).json({ error: 'Akun Anda dinonaktifkan. Hubungi admin.' });
  }
  const token = sign({ id: user.id, role: user.role, name: user.name }, user.token_version);
  res.json({ token, user: publicUser(user) });
}));

router.get('/me', requireAuth, ah(async (req, res) => {
  const user = await getRow('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (!user) return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
  res.json({ user: publicUser(user) });
}));

// Ganti password sendiri (wajib verifikasi password lama)
router.post('/ganti-password', requireAuth, ah(async (req, res) => {
  const { password_lama, password_baru } = req.body || {};
  if (!password_lama) return res.status(400).json({ error: 'Password lama wajib diisi' });
  if (!password_baru || password_baru.length < 8) return res.status(400).json({ error: 'Password baru minimal 8 karakter' });
  if (password_baru.length > 72) return res.status(400).json({ error: 'Password baru terlalu panjang (maks. 72 karakter)' });
  if (password_lama === password_baru) return res.status(400).json({ error: 'Password baru harus berbeda dari password lama' });

  const user = await getRow('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (!user) return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
  if (user.status !== 'aktif') return res.status(403).json({ error: 'Akun Anda dinonaktifkan. Hubungi admin.' });
  const ok = await bcrypt.compare(password_lama, user.password);
  if (!ok) return res.status(400).json({ error: 'Password lama salah' });

  const newHash = await bcrypt.hash(password_baru, 10);
  await runSql('UPDATE users SET password = ? WHERE id = ?', [newHash, user.id]);
  // Batalkan seluruh sesi (token lama langsung kedaluwarsa)
  await bumpTokenVersion(user.id);
  res.json({ message: 'Password berhasil diubah. Silakan masuk kembali dengan password baru.' });
}));

// ---------- Lupa / reset password ----------
const RESET_TTL_HOURS = 2;
const ALLOW_DEV_RESET_URL = process.env.ALLOW_DEV_RESET_URL === '1';

function appBaseUrl() {
  return (process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, '');
}

// Kirim email via SMTP bila tersedia (opsional: SMTP_HOST/PORT/USER/PASS/FROM + nodemailer terpasang)
function sendResetMail(user, token) {
  let nodemailer;
  try { nodemailer = require('nodemailer'); } catch (e) { return Promise.resolve(false); }
  const host = process.env.SMTP_HOST;
  if (!host) return Promise.resolve(false);
  const transporter = nodemailer.createTransport({
    host,
    port: +(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === '1',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  const link = `${appBaseUrl()}/reset?token=${token}`;
  return transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER || 'noreply@localhost',
    to: user.email,
    subject: 'Reset Password — SiBing',
    text: `Halo,\n\nKlik tautan berikut untuk mengatur ulang password Anda (berlaku ${RESET_TTL_HOURS} jam):\n${link}\n\nAbaikan email ini bila bukan Anda yang memintanya.`,
  }).then(() => true).catch((e) => { console.error('Gagal kirim email reset:', e.message); return false; });
}

router.post('/forgot', loginLimiter, ah(async (req, res) => {
  const email = String((req.body || {}).email || '').toLowerCase().trim();
  if (!email || !EMAIL_RE.test(email)) {
    return res.status(400).json({ error: 'Format email tidak valid' });
  }
  const user = await getRow('SELECT id, status FROM users WHERE email = ?', [email]);
  if (user && user.status === 'aktif') {
    const token = crypto.randomBytes(32).toString('hex');
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    const expires = new Date(Date.now() + RESET_TTL_HOURS * 3600 * 1000);
    await runSql('INSERT INTO password_resets (user_id, token_hash, expires_at, used) VALUES (?, ?, ?, 0)', [user.id, hash, expires]);
    if (ALLOW_DEV_RESET_URL) {
      // Hanya aktif jika operator mengaktifkan secara eksplisit — BUKAN default.
      return res.json({ message: 'Tautan reset disiapkan.', devResetUrl: `${appBaseUrl()}/reset?token=${token}` });
    }
    await sendResetMail(user, token);
  }
  // Selalu respons generik agar tidak bocor (user-enumeration).
  res.json({ message: 'Jika email terdaftar dan aktif, Anda akan menerima instruksi reset password.' });
}));

router.post('/reset', loginLimiter, ah(async (req, res) => {
  const { token, password } = req.body || {};
  if (!token) return res.status(400).json({ error: 'Token reset tidak valid atau sudah kedaluwarsa' });
  if (!password || password.length < 8) return res.status(400).json({ error: 'Password minimal 8 karakter' });
  if (password.length > 72) return res.status(400).json({ error: 'Password terlalu panjang (maks. 72 karakter)' });
  const hash = crypto.createHash('sha256').update(String(token)).digest('hex');
  const pr = await getRow('SELECT * FROM password_resets WHERE token_hash = ? AND used = 0 AND expires_at > NOW() ORDER BY id DESC LIMIT 1', [hash]);
  if (!pr) return res.status(400).json({ error: 'Token reset tidak valid atau sudah kedaluwarsa' });
  const user = await getRow('SELECT id, status FROM users WHERE id = ?', [pr.user_id]);
  if (!user || user.status !== 'aktif') return res.status(400).json({ error: 'Akun tidak ditemukan atau dinonaktifkan' });
  const newHash = await bcrypt.hash(password, 10);
  await runSql('UPDATE users SET password = ? WHERE id = ?', [newHash, user.id]);
  await runSql('UPDATE password_resets SET used = 1 WHERE user_id = ?', [user.id]);
  await bumpTokenVersion(user.id);
  res.json({ message: 'Password berhasil direset. Silakan masuk dengan password baru.' });
}));

module.exports = router;