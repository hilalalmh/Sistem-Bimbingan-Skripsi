const express = require('express');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const { getRow, getRows, runSql } = require('../config/db');
const { requireRole, bumpTokenVersion } = require('../middleware/auth');
const { ah } = require('../middleware/async');
const { safeFilePath } = require('../middleware/upload');
const { notify } = require('../services/notifier');

const router = express.Router();
router.use(requireRole('admin'));

const ROLES = ['mahasiswa', 'dosen', 'admin'];
const STATUSES = ['aktif', 'nonaktif'];
const SKRIPSI_STATUSES = ['draft', 'dikirim', 'dalam_review', 'direvisi', 'disetujui', 'ditolak'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Kunci rahasia hanya ditampilkan sebagai sudah-terpasang ('***')
const SECRET_KEYS = new Set(['openai_api_key', 'languagetool_api_key', 'gemini_api_key']);

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id, name: u.name, email: u.email, role: u.role,
    nim_nip: u.nim_nip, prodi: u.prodi, status: u.status, created_at: u.created_at,
  };
}

function sanitizeConfig(rows) {
  const c = {};
  for (const { key, value } of rows) {
    c[key] = SECRET_KEYS.has(key) && value ? '***tersimpan***' : value;
  }
  return c;
}

// ---- Statistik / monitoring ----
router.get('/stats', ah(async (req, res) => {
  const count = async (sql) => (await getRow(sql)).c;
  const perRole = await getRows('SELECT role, COUNT(*) AS c FROM users GROUP BY role');
  const bimbinganByStatus = await getRows('SELECT status, COUNT(*) AS c FROM bimbingan GROUP BY status');
  const analyses = await getRow("SELECT COUNT(*) AS c, AVG(overall) AS avg FROM analyses WHERE status='selesai'");
  const recentBimbingan = await getRows(`
    SELECT b.*, s.judul, u.name AS mahasiswa_name, du.name AS dosen_name
    FROM bimbingan b JOIN skripsi s ON s.id=b.skripsi_id JOIN users u ON u.id=b.mahasiswa_id JOIN users du ON du.id=b.dosen_id
    ORDER BY b.created_at DESC LIMIT 10
  `);
  res.json({
    data: {
      users: { total: await count('SELECT COUNT(*) AS c FROM users'), perRole },
      skripsi: await count('SELECT COUNT(*) AS c FROM skripsi'),
      bimbingan: { total: await count('SELECT COUNT(*) AS c FROM bimbingan'), byStatus: bimbinganByStatus },
      analyses,
      recentBimbingan,
    },
  });
}));

// ---- Kelola user ----
router.get('/users', ah(async (req, res) => {
  const { role, q } = req.query;
  let sql = 'SELECT * FROM users';
  const conds = [];
  const params = [];
  if (role) { conds.push('role = ?'); params.push(role); }
  if (q) { conds.push('(name LIKE ? OR email LIKE ? OR nim_nip LIKE ?)'); params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (conds.length) sql += ' WHERE ' + conds.join(' AND ');
  sql += ' ORDER BY created_at DESC';
  res.json({ data: (await getRows(sql, params)).map(publicUser) });
}));

router.post('/users', ah(async (req, res) => {
  const { name, email, password, role, nim_nip, prodi } = req.body || {};
  if (!name || !email || !password || !role) {
    return res.status(400).json({ error: 'name, email, password, dan role wajib diisi' });
  }
  if (!ROLES.includes(role)) return res.status(400).json({ error: 'role tidak valid' });
  if (!EMAIL_RE.test(String(email))) return res.status(400).json({ error: 'Format email tidak valid' });
  if (String(name).length > 100) return res.status(400).json({ error: 'Nama terlalu panjang' });
  if (password.length < 8 || password.length > 72) {
    return res.status(400).json({ error: 'Password harus 8–72 karakter' });
  }
  if (await getRow('SELECT id FROM users WHERE email = ?', [String(email).toLowerCase()])) {
    return res.status(409).json({ error: 'Email sudah terdaftar' });
  }
  const info = await runSql('INSERT INTO users (name, email, password, role, nim_nip, prodi) VALUES (?, ?, ?, ?, ?, ?)',
    [String(name), String(email).toLowerCase(), await bcrypt.hash(password, 10), role, nim_nip || null, prodi || null]);
  res.status(201).json({ data: publicUser(await getRow('SELECT * FROM users WHERE id = ?', [info.insertId])) });
}));

router.put('/users/:id', ah(async (req, res) => {
  const user = await getRow('SELECT * FROM users WHERE id = ?', [+req.params.id]);
  if (!user) return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
  const { name, email, role, nim_nip, prodi, status, password } = req.body || {};
  // Amankan akun sendiri: larang menurunkan peran / menonaktifkan diri sendiri
  if (user.id === req.user.id && ((role && role !== 'admin') || status === 'nonaktif')) {
    return res.status(400).json({ error: 'Tidak dapat mengubah peran atau menonaktifkan akun Anda sendiri' });
  }
  if (email !== undefined && (!EMAIL_RE.test(String(email)) || String(email).length > 150)) {
    return res.status(400).json({ error: 'Format email tidak valid' });
  }
  if (role !== undefined && !ROLES.includes(role)) return res.status(400).json({ error: 'role tidak valid' });
  if (status !== undefined && !STATUSES.includes(status)) return res.status(400).json({ error: 'status tidak valid' });
  if (password !== undefined && (password.length < 8 || password.length > 72)) {
    return res.status(400).json({ error: 'Password harus 8–72 karakter' });
  }
  const finalEmail = email !== undefined ? String(email).toLowerCase() : undefined;
  if (finalEmail && await getRow('SELECT id FROM users WHERE email = ? AND id != ?', [finalEmail, user.id])) {
    return res.status(409).json({ error: 'Email sudah dipakai pengguna lain' });
  }
  const fields = [];
  const params = [];
  for (const [k, v] of Object.entries({ name, role, nim_nip, prodi, status })) {
    if (v !== undefined && v !== '') { fields.push(`${k} = ?`); params.push(v); }
  }
  if (finalEmail) { fields.push('email = ?'); params.push(finalEmail); }
  if (password) { fields.push('password = ?'); params.push(await bcrypt.hash(password, 10)); }
  if (!fields.length) return res.status(400).json({ error: 'Tidak ada data yang diubah' });
  params.push(user.id);
  await runSql(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, params);
  // Ganti password/peran → paksa semua token lama kedaluwarsa
  if (password !== undefined || (role !== undefined && role !== user.role)) {
    await bumpTokenVersion(user.id);
  }
  const updated = await getRow('SELECT * FROM users WHERE id = ?', [user.id]);
  res.json({ data: publicUser(updated) });
}));

router.delete('/users/:id', ah(async (req, res) => {
  const user = await getRow('SELECT * FROM users WHERE id = ?', [+req.params.id]);
  if (!user) return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
  if (user.role === 'admin') return res.status(400).json({ error: 'Admin tidak dapat dihapus melalui API' });
  const dependents = await getRow("SELECT (SELECT COUNT(*) FROM skripsi WHERE user_id=?) + (SELECT COUNT(*) FROM bimbingan WHERE mahasiswa_id=? OR dosen_id=?) + (SELECT COUNT(*) FROM pembimbing WHERE dosen_id=?) AS c", [user.id, user.id, user.id, user.id]);
  if (dependents.c > 0) return res.status(409).json({ error: 'Pengguna masih memiliki data skripsi/bimbingan. Nonaktifkan saja.' });
  await runSql('DELETE FROM users WHERE id = ?', [user.id]);
  res.json({ message: 'Pengguna dihapus' });
}));

// ---- Konfigurasi sistem ----
router.get('/config', ah(async (req, res) => {
  const rows = await getRows('SELECT `key`, value FROM system_config ORDER BY `key`');
  res.json({ data: sanitizeConfig(rows) });
}));

router.put('/config', ah(async (req, res) => {
  const body = req.body || {};
  const allowed = new Set([
    'site_name', 'tahun_akademik', 'max_analysis_sec',
    'openai_enabled', 'openai_api_key', 'openai_model', 'openai_base_url',
    'gemini_enabled', 'gemini_api_key', 'gemini_model',
    'languagetool_enabled', 'languagetool_api_url', 'languagetool_api_key',
  ]);
  let n = 0;
  for (const [k, v] of Object.entries(body)) {
    if (!allowed.has(k)) continue;
    // nilai '***' = tidak diubah (indikator sudah terpasang dari form)
    if (SECRET_KEYS.has(k) && v === '***tersimpan***') continue;
    // base_url hanya boleh HTTPS (kecuali kosong = reset ke default) — cegah exfiltrasi key via HTTP
    if ((k === 'openai_base_url' || k === 'languagetool_api_url') && String(v).trim() !== '' && !String(v).trim().startsWith('https://')) {
      return res.status(400).json({ error: `${k} harus diawali https://` });
    }
    await runSql('INSERT INTO system_config (`key`, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)', [k, String(v)]);
    n++;
  }
  const rows = await getRows('SELECT `key`, value FROM system_config');
  res.json({ message: `${n} pengaturan disimpan`, data: sanitizeConfig(rows) });
}));

// ---- Topik ----
router.get('/topik', ah(async (req, res) => {
  const rows = await getRows('SELECT t.*, (SELECT COUNT(*) FROM skripsi s WHERE s.topik_id = t.id) AS jml_skripsi FROM topik t ORDER BY t.nama');
  res.json({ data: rows });
}));

router.post('/topik', ah(async (req, res) => {
  const { nama, prodi } = req.body || {};
  if (!nama) return res.status(400).json({ error: 'Nama topik wajib diisi' });
  const dup = await getRow('SELECT id FROM topik WHERE nama = ?', [String(nama).trim()]);
  if (dup) return res.status(409).json({ error: 'Topik dengan nama tersebut sudah ada' });
  const info = await runSql('INSERT INTO topik (nama, prodi) VALUES (?, ?)', [String(nama).trim(), prodi || null]);
  res.status(201).json({ data: await getRow('SELECT * FROM topik WHERE id = ?', [info.insertId]) });
}));

router.put('/topik/:id', ah(async (req, res) => {
  const t = await getRow('SELECT * FROM topik WHERE id = ?', [+req.params.id]);
  if (!t) return res.status(404).json({ error: 'Topik tidak ditemukan' });
  const { nama, prodi, aktif } = req.body || {};
  await runSql('UPDATE topik SET nama = ?, prodi = ?, aktif = ? WHERE id = ?',
    [nama !== undefined && nama !== '' ? String(nama).trim() : t.nama, prodi !== undefined ? prodi : t.prodi, aktif !== undefined ? (aktif ? 1 : 0) : t.aktif, t.id]);
  res.json({ data: await getRow('SELECT * FROM topik WHERE id = ?', [t.id]) });
}));

router.delete('/topik/:id', ah(async (req, res) => {
  const t = await getRow('SELECT * FROM topik WHERE id = ?', [+req.params.id]);
  if (!t) return res.status(404).json({ error: 'Topik tidak ditemukan' });
  const used = await getRow('SELECT COUNT(*) AS c FROM skripsi WHERE topik_id = ?', [t.id]);
  if (used.c > 0) return res.status(409).json({ error: 'Topik masih dipakai oleh skripsi, tidak dapat dihapus' });
  await runSql('DELETE FROM topik WHERE id = ?', [t.id]);
  res.json({ message: 'Topik dihapus' });
}));

// ---- Tahun akademik ----
router.get('/tahun-akademik', ah(async (req, res) => {
  res.json({ data: await getRows('SELECT * FROM tahun_akademik ORDER BY nama DESC') });
}));

router.post('/tahun-akademik', ah(async (req, res) => {
  const { nama } = req.body || {};
  if (!nama) return res.status(400).json({ error: 'Nama tahun akademik wajib diisi' });
  const dup = await getRow('SELECT id FROM tahun_akademik WHERE nama = ?', [String(nama).trim()]);
  if (dup) return res.status(409).json({ error: 'Tahun akademik tersebut sudah ada' });
  const info = await runSql('INSERT INTO tahun_akademik (nama) VALUES (?)', [String(nama).trim()]);
  res.status(201).json({ data: await getRow('SELECT * FROM tahun_akademik WHERE id = ?', [info.insertId]) });
}));

router.post('/tahun-akademik/:id/aktif', ah(async (req, res) => {
  const t = await getRow('SELECT id FROM tahun_akademik WHERE id = ?', [+req.params.id]);
  if (!t) return res.status(404).json({ error: 'Tahun akademik tidak ditemukan' });
  await runSql('UPDATE tahun_akademik SET aktif = 0');
  await runSql('UPDATE tahun_akademik SET aktif = 1 WHERE id = ?', [+req.params.id]);
  res.json({ message: 'Tahun akademik diaktifkan' });
}));

// ---- Kelola skripsi (admin) ----
router.put('/skripsi/:id', ah(async (req, res) => {
  const s = await getRow('SELECT * FROM skripsi WHERE id = ?', [+req.params.id]);
  if (!s) return res.status(404).json({ error: 'Skripsi tidak ditemukan' });
  const { judul, topik_id, status } = req.body || {};
  const fields = [];
  const params = [];
  if (judul !== undefined) {
    if (!String(judul).trim()) return res.status(400).json({ error: 'Judul skripsi tidak boleh kosong' });
    if (String(judul).length > 255) return res.status(400).json({ error: 'Judul terlalu panjang (maks. 255 karakter)' });
    fields.push('judul = ?'); params.push(String(judul).trim());
  }
  if (topik_id !== undefined) {
    if (topik_id !== '' && topik_id !== null) {
      const t = await getRow('SELECT id FROM topik WHERE id = ?', [+topik_id]);
      if (!t) return res.status(400).json({ error: 'Topik tidak ditemukan' });
      fields.push('topik_id = ?'); params.push(+topik_id);
    } else {
      fields.push('topik_id = NULL');
    }
  }
  if (status !== undefined) {
    if (!SKRIPSI_STATUSES.includes(status)) return res.status(400).json({ error: 'Status tidak valid' });
    fields.push('status = ?'); params.push(status);
  }
  if (!fields.length) return res.status(400).json({ error: 'Tidak ada data yang diubah' });
  params.push(s.id);
  await runSql(`UPDATE skripsi SET ${fields.join(', ')}, updated_at = NOW() WHERE id = ?`, params);
  const updated = await getRow(`
    SELECT s.*, u.name AS mahasiswa_name, u.nim_nip AS nim, t.nama AS topik
    FROM skripsi s JOIN users u ON u.id = s.user_id LEFT JOIN topik t ON t.id = s.topik_id WHERE s.id = ?
  `, [s.id]);
  res.json({ data: updated });
}));

// Hapus skripsi beserta seluruh relasinya (FK tanpa ON DELETE CASCADE → bersihkan manual)
router.delete('/skripsi/:id', ah(async (req, res) => {
  const s = await getRow('SELECT * FROM skripsi WHERE id = ?', [+req.params.id]);
  if (!s) return res.status(404).json({ error: 'Skripsi tidak ditemukan' });
  const bimbinganIds = (await getRows('SELECT id FROM bimbingan WHERE skripsi_id = ?', [s.id])).map((b) => b.id);
  const files = await getRows('SELECT id, filename FROM files WHERE skripsi_id = ?', [s.id]);
  if (bimbinganIds.length) {
    const ph = bimbinganIds.map(() => '?').join(', ');
    await runSql(`DELETE FROM user_seen WHERE bimbingan_id IN (${ph})`, bimbinganIds);
    await runSql(`DELETE FROM revisi WHERE bimbingan_id IN (${ph})`, bimbinganIds);
    await runSql(`DELETE FROM bimbingan WHERE id IN (${ph})`, bimbinganIds);
  }
  await runSql('DELETE FROM analyses WHERE skripsi_id = ?', [s.id]);
  await runSql('DELETE FROM files WHERE skripsi_id = ?', [s.id]);
  await runSql('DELETE FROM pembimbing WHERE skripsi_id = ?', [s.id]);
  await runSql('DELETE FROM skripsi WHERE id = ?', [s.id]);
  for (const f of files) {
    const p = safeFilePath(f.filename);
    if (p) fs.unlink(p, () => {});
  }
  res.json({ message: 'Skripsi beserta seluruh berkas dan riwayatnya dihapus' });
}));

// ---- Penugasan pembimbing ----
router.get('/pembimbing', ah(async (req, res) => {
  const rows = await getRows(`
    SELECT p.*, s.judul, m.name AS mahasiswa_name, d.name AS dosen_name
    FROM pembimbing p JOIN skripsi s ON s.id = p.skripsi_id
      JOIN users m ON m.id = s.user_id JOIN users d ON d.id = p.dosen_id
    ORDER BY p.skripsi_id, p.ke
  `);
  res.json({ data: rows });
}));

router.post('/pembimbing', ah(async (req, res) => {
  const { skripsi_id, dosen_id, ke } = req.body || {};
  if (!skripsi_id || !dosen_id) return res.status(400).json({ error: 'skripsi_id dan dosen_id wajib diisi' });
  const skripsi = await getRow('SELECT * FROM skripsi WHERE id = ?', [+skripsi_id]);
  const dosen = await getRow("SELECT * FROM users WHERE id = ? AND role='dosen'", [+dosen_id]);
  if (!skripsi) return res.status(404).json({ error: 'Skripsi tidak ditemukan' });
  if (!dosen) return res.status(400).json({ error: 'Dosen tidak ditemukan' });
  const existing = await getRow('SELECT * FROM pembimbing WHERE skripsi_id = ? AND dosen_id = ?', [skripsi.id, dosen.id]);
  if (existing) return res.status(409).json({ error: 'Dosen sudah menjadi pembimbing skripsi ini' });
  const cnt = await getRow('SELECT COUNT(*) AS c FROM pembimbing WHERE skripsi_id = ?', [skripsi.id]);
  const defaultKe = (cnt.c || 0) + 1;
  const info = await runSql('INSERT INTO pembimbing (skripsi_id, dosen_id, ke) VALUES (?, ?, ?)', [skripsi.id, dosen.id, ke || defaultKe]);
  notify('penugasan', skripsi.user_id, {
    skripsi_id: skripsi.id, dosen_id: dosen.id,
    message: 'Dosen ' + dosen.name + ' ditugaskan sebagai pembimbing skripsi Anda.',
  });
  res.status(201).json({ data: await getRow('SELECT * FROM pembimbing WHERE id = ?', [info.insertId]) });
}));

router.delete('/pembimbing/:id', ah(async (req, res) => {
  const p = await getRow('SELECT * FROM pembimbing WHERE id = ?', [+req.params.id]);
  if (!p) return res.status(404).json({ error: 'Penugasan tidak ditemukan' });
  await runSql('DELETE FROM pembimbing WHERE id = ?', [p.id]);
  const skripsi = await getRow('SELECT id, user_id FROM skripsi WHERE id = ?', [p.skripsi_id]);
  if (skripsi) {
    notify('penugasan', skripsi.user_id, {
      skripsi_id: skripsi.id,
      message: 'Sebuah penugasan pembimbing pada skripsi Anda telah dihapus admin.',
    });
  }
  res.json({ message: 'Penugasan pembimbing dihapus' });
}));

module.exports = router;