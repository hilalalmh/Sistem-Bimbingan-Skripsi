const express = require('express');
const path = require('path');
const fs = require('fs');
const { getRow, getRows, runSql } = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { ah } = require('../middleware/async');
const { upload, uploadLimiter, validateFileContent, safeFilePath, uploadDir } = require('../middleware/upload');
const { serializeAnalysis, enqueueAnalysis } = require('../services/analysisQueue');

const router = express.Router();

const ALLOWED_TYPES = ['proposal', 'naskah', 'revisi'];

// Batas analisis AI per user (memanggil API eksternal berbiaya) — 6/jam/user, reset in-memory
const ANALYSIS_PER_HOUR = 6;
const analysisLimits = new Map();
function checkAnalysisLimit(userId) {
  const now = Date.now();
  let r = analysisLimits.get(userId);
  if (!r || r.resetAt < now) {
    r = { count: 0, resetAt: now + 3600 * 1000 };
    analysisLimits.set(userId, r);
  }
  r.count += 1;
  return r.count <= ANALYSIS_PER_HOUR;
}

async function getSkripsiForUser(id, user) {
  const row = await getRow(`
    SELECT s.*, u.name AS mahasiswa_name, u.nim_nip AS nim, u.prodi,
    (SELECT name FROM users WHERE id = s.user_id) AS owner_name
    FROM skripsi s JOIN users u ON u.id = s.user_id WHERE s.id = ?
  `, [id]);
  if (!row) return null;
  const isOwner = row.user_id === user.id;
  const isDosen = await getRow('SELECT 1 FROM pembimbing WHERE skripsi_id = ? AND dosen_id = ?', [id, user.id]);
  const isAdmin = user.role === 'admin';
  if (!isOwner && !isDosen && !isAdmin) return null;
  return row;
}

// Middleware: cek akses skripsi SEBELUM file ditulis ke disk
const canAccessSkripsi = ah(async (req, res, next) => {
  const skripsi = await getSkripsiForUser(+req.params.id, req.user);
  if (!skripsi) return res.status(404).json({ error: 'Skripsi tidak ditemukan' });
  if (req.user.role === 'mahasiswa' && skripsi.user_id !== req.user.id) {
    return res.status(403).json({ error: 'Bukan skripsi milik Anda' });
  }
  req.skripsi = skripsi;
  next();
});

// Daftar skripsi milik saya / bimbingan saya
router.get('/', requireAuth, ah(async (req, res) => {
  let rows;
  if (req.user.role === 'mahasiswa') {
    rows = await getRows(`
      SELECT s.*, u.name AS mahasiswa_name, u.nim_nip AS nim,
        (SELECT COUNT(*) FROM files f WHERE f.skripsi_id = s.id AND f.file_type='naskah') AS jml_naskah,
        (SELECT MAX(a.overall) FROM analyses a JOIN files f ON f.id = a.file_id WHERE f.skripsi_id = s.id AND a.status='selesai') AS nilai_ai
      FROM skripsi s JOIN users u ON u.id = s.user_id
      WHERE s.user_id = ? ORDER BY s.updated_at DESC
    `, [req.user.id]);
  } else {
    rows = await getRows(`
      SELECT s.*, u.name AS mahasiswa_name, u.nim_nip AS nim,
        (SELECT COUNT(*) FROM files f WHERE f.skripsi_id = s.id AND f.file_type='naskah') AS jml_naskah,
        (SELECT MAX(a.overall) FROM analyses a JOIN files f ON f.id = a.file_id WHERE f.skripsi_id = s.id AND a.status='selesai') AS nilai_ai,
        (SELECT CONCAT(p.ke, '. ', (SELECT name FROM users WHERE id = p.dosen_id)) FROM pembimbing p WHERE p.skripsi_id = s.id AND p.dosen_id = ?) AS pembimbing_saya
      FROM skripsi s JOIN users u ON u.id = s.user_id
      WHERE s.id IN (SELECT skripsi_id FROM pembimbing WHERE dosen_id = ?) OR ? IN (SELECT id FROM users WHERE role='admin')
      ORDER BY s.updated_at DESC
    `, [req.user.id, req.user.id, req.user.id]);
  }
  res.json({ data: rows });
}));

// Detail skripsi + files + analyses + pembimbing
router.get('/:id', requireAuth, ah(async (req, res) => {
  const skripsi = await getSkripsiForUser(+req.params.id, req.user);
  if (!skripsi) return res.status(404).json({ error: 'Skripsi tidak ditemukan' });

  const files = (await getRows('SELECT * FROM files WHERE skripsi_id = ? ORDER BY version DESC, id DESC', [skripsi.id]))
    .map((f) => ({ id: f.id, skripsi_id: f.skripsi_id, user_id: f.user_id, version: f.version, file_type: f.file_type, original_name: f.original_name, mime: f.mime, size: f.size, uploaded_at: f.uploaded_at }));
  const analyses = (await getRows(`SELECT a.*, f.version, f.original_name FROM analyses a JOIN files f ON f.id = a.file_id WHERE a.skripsi_id = ? ORDER BY a.id DESC`, [skripsi.id])).map(serializeAnalysis);
  const pembimbing = await getRows(`
    SELECT p.ke, u.id AS dosen_id, u.name, u.nim_nip, u.prodi FROM pembimbing p JOIN users u ON u.id = p.dosen_id
    WHERE p.skripsi_id = ? ORDER BY p.ke
  `, [skripsi.id]);
  const topik = skripsi.topik_id ? await getRow('SELECT * FROM topik WHERE id = ?', [skripsi.topik_id]) : null;

  res.json({ data: { ...skripsi, files, analyses, pembimbing, topik } });
}));

// Buat skripsi baru
router.post('/', requireRole('mahasiswa'), ah(async (req, res) => {
  const { judul, topik_id, summary } = req.body || {};
  if (!judul || !String(judul).trim()) return res.status(400).json({ error: 'Judul skripsi wajib diisi' });
  if (String(judul).length > 255) return res.status(400).json({ error: 'Judul terlalu panjang (maks. 255 karakter)' });
  const existingSkripsi = await getRow('SELECT id FROM skripsi WHERE user_id = ?', [req.user.id]);
  if (existingSkripsi) {
    return res.status(409).json({ error: 'Anda sudah memiliki skripsi. Satu mahasiswa hanya dapat memiliki satu skripsi.' });
  }

  let topikId = topik_id || null;
  if (req.body.topik && String(req.body.topik).trim()) {
    const nama = String(req.body.topik).trim();
    if (nama.length > 255) return res.status(400).json({ error: 'Nama topik terlalu panjang (maks. 255 karakter)' });
    let t = await getRow('SELECT id FROM topik WHERE nama = ?', [nama]);
    if (!t) {
      await runSql('INSERT IGNORE INTO topik (nama, prodi, aktif) VALUES (?, ?, 1)', [nama, req.user.prodi || null]);
      t = await getRow('SELECT id FROM topik WHERE nama = ?', [nama]);
    }
    topikId = t ? t.id : null;
  }

  const info = await runSql('INSERT INTO skripsi (user_id, judul, topik_id, summary) VALUES (?, ?, ?, ?)',
    [req.user.id, String(judul).trim(), topikId, summary || null]);
  res.status(201).json({ data: await getRow('SELECT * FROM skripsi WHERE id = ?', [info.insertId]) });
}));

// Upload dokumen (proposal/naskah/revisi) — hanya pemilik skripsi (mahasiswa) atau admin
router.post('/:id/files', requireAuth, canAccessSkripsi, uploadLimiter, (req, res, next) => {
  if (req.user.role !== 'mahasiswa' && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Hanya mahasiswa pemilik skripsi yang dapat mengunggah berkas' });
  }
  next();
}, upload.single('file'), ah(async (req, res) => {
  const skripsi = req.skripsi;
  const fileType = (req.body.file_type || 'naskah').toLowerCase();
  if (!ALLOWED_TYPES.includes(fileType)) {
    if (req.file) fs.unlink(path.join(uploadDir, req.file.filename), () => {});
    return res.status(400).json({ error: 'file_type tidak valid. Gunakan proposal/naskah/revisi' });
  }
  if (!req.file) return res.status(400).json({ error: 'Berkas wajib diunggah' });

  // Validasi isi berkas (magic bytes); hapus bila palsu
  try {
    validateFileContent(req.file.path, req.file.originalname);
  } catch (e) {
    fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: e.message });
  }

  const latest = await getRow('SELECT MAX(version) AS v FROM files WHERE skripsi_id = ? AND file_type = ?', [skripsi.id, fileType]);
  const version = (latest.v || 0) + 1;

  const info = await runSql(`
    INSERT INTO files (skripsi_id, user_id, version, file_type, original_name, filename, mime, size)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `, [skripsi.id, req.user.id, version, fileType, req.file.originalname, req.file.filename, req.file.mimetype, req.file.size]);

  await runSql("UPDATE skripsi SET updated_at = NOW() WHERE id = ?", [skripsi.id]);

  res.status(201).json({
    data: await getRow('SELECT * FROM files WHERE id = ?', [info.insertId]),
    message: `Berkas ${req.file.originalname} berhasil diunggah (versi ${version}).`,
  });
}));

// Unduh berkas
router.get('/files/:fileId/download', requireAuth, ah(async (req, res) => {
  const file = await getRow(`
    SELECT f.*, s.user_id AS owner_id FROM files f JOIN skripsi s ON s.id = f.skripsi_id WHERE f.id = ?
  `, [+req.params.fileId]);
  if (!file) return res.status(404).json({ error: 'Berkas tidak ditemukan' });

  const isOwner = file.owner_id === req.user.id;
  const isDosen = await getRow('SELECT 1 FROM pembimbing WHERE skripsi_id = ? AND dosen_id = ?', [file.skripsi_id, req.user.id]);
  if (!isOwner && !isDosen && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Tidak berhak mengunduh berkas ini' });
  }
  const p = safeFilePath(file.filename);
  if (!p || !fs.existsSync(p)) return res.status(404).json({ error: 'Berkas tidak ditemukan di server' });
  // Sanitasi nama untuk header Content-Disposition (cegah header-injection)
  res.download(p, file.original_name.replace(/[^a-zA-Z0-9._\-\s]/g, '_'));
}));

// Jalankan analisis AI (asinkron): balasan 202 langsung, pekerjaan dijalankan via antrean
router.post('/:id/analyze', requireAuth, canAccessSkripsi, ah(async (req, res) => {
  if (!checkAnalysisLimit(req.user.id)) {
    return res.status(429).json({ error: 'Batas analisis AI tercapai (maks. 6 per jam). Coba lagi nanti.' });
  }
  const skripsi = req.skripsi;

  const fileId = req.body.file_id;
  let file;
  if (fileId) {
    file = await getRow('SELECT * FROM files WHERE id = ? AND skripsi_id = ?', [+fileId, skripsi.id]);
  } else {
    file = await getRow("SELECT * FROM files WHERE skripsi_id = ? AND file_type = 'naskah' ORDER BY version DESC LIMIT 1", [skripsi.id]);
  }
  if (!file) return res.status(400).json({ error: 'Tidak ada berkas naskah untuk dianalisis' });

  const analysisInfo = await runSql(`
    INSERT INTO analyses (file_id, skripsi_id, provider, status) VALUES (?, ?, 'offline', 'processing')
  `, [file.id, skripsi.id]);
  const analysisId = analysisInfo.insertId;

  enqueueAnalysis(analysisId);

  res.status(202).json({
    data: serializeAnalysis(await getRow('SELECT * FROM analyses WHERE id = ?', [analysisId])),
    message: 'Analisis dijalankan di latar belakang. Status akan diperbarui otomatis.',
  });
}));

// Ambil hasil analisis (disertai info skripsi untuk laporan cetak)
router.get('/analyses/:id', requireAuth, ah(async (req, res) => {
  const row = await getRow('SELECT * FROM analyses WHERE id = ?', [+req.params.id]);
  if (!row) return res.status(404).json({ error: 'Hasil analisis tidak ditemukan' });
  const skripsi = await getSkripsiForUser(row.skripsi_id, req.user);
  if (!skripsi) return res.status(403).json({ error: 'Tidak berhak mengakses hasil analisis ini' });
  const topik = skripsi.topik_id ? await getRow('SELECT nama FROM topik WHERE id = ?', [skripsi.topik_id]) : null;
  const file = row.file_id ? await getRow('SELECT original_name, version, file_type FROM files WHERE id = ?', [row.file_id]) : null;
  res.json({
    data: serializeAnalysis(row),
    skripsi: {
      id: skripsi.id, judul: skripsi.judul, status: skripsi.status,
      mahasiswa_name: skripsi.mahasiswa_name, nim: skripsi.nim,
      prodi: skripsi.prodi, topik: (topik && topik.nama) || null,
      file: file ? { original_name: file.original_name, version: file.version, file_type: file.file_type } : null,
    },
  });
}));

module.exports = router;