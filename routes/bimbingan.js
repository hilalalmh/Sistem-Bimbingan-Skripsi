const express = require('express');
const fs = require('fs');
const { getRow, getRows, runSql } = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { ah } = require('../middleware/async');
const { upload, uploadLimiter, validateFileContent } = require('../middleware/upload');
const { notify } = require('../services/notifier');

const router = express.Router();

async function adminIds() {
  return (await getRows("SELECT id FROM users WHERE role='admin' AND status='aktif'")).map((u) => u.id);
}

function hasAccess(bimbingan, user) {
  if (user.role === 'admin') return true;
  if (user.role === 'mahasiswa') return bimbingan.mahasiswa_id === user.id;
  return bimbingan.dosen_id === user.id;
}

async function canCreateBimbingan(skripsi, user) {
  if (skripsi.user_id !== user.id) return false;
  const pembimbing = await getRow('SELECT COUNT(*) AS c FROM pembimbing WHERE skripsi_id = ?', [skripsi.id]);
  return pembimbing.c > 0;
}

// Kirim permintaan bimbingan (mahasiswa)
router.post('/', requireRole('mahasiswa'), ah(async (req, res) => {
  const { skripsi_id, dosen_id, subjek, pesan } = req.body || {};
  if (!skripsi_id || !dosen_id || !subjek) {
    return res.status(400).json({ error: 'skripsi_id, dosen_id, dan subjek wajib diisi' });
  }
  if (String(subjek).length > 200) return res.status(400).json({ error: 'Subjek terlalu panjang (maks. 200 karakter)' });
  if (pesan && String(pesan).length > 2000) return res.status(400).json({ error: 'Pesan terlalu panjang (maks. 2000 karakter)' });
  const skripsi = await getRow('SELECT * FROM skripsi WHERE id = ?', [+skripsi_id]);
  if (!skripsi) return res.status(404).json({ error: 'Skripsi tidak ditemukan' });
  if (!await canCreateBimbingan(skripsi, req.user)) {
    return res.status(403).json({ error: 'Anda tidak dapat mengajukan bimbingan untuk skripsi ini' });
  }
  const isPembimbing = await getRow('SELECT 1 FROM pembimbing WHERE skripsi_id = ? AND dosen_id = ?', [skripsi.id, +dosen_id]);
  if (!isPembimbing) return res.status(400).json({ error: 'Dosen bukan pembimbing skripsi ini' });
  const active = await getRow("SELECT id FROM bimbingan WHERE skripsi_id = ? AND dosen_id = ? AND status IN ('menunggu','diproses')", [skripsi.id, +dosen_id]);
  if (active) return res.status(409).json({ error: 'Masih ada bimbingan aktif dengan dosen tersebut pada skripsi ini' });

  const info = await runSql(`
    INSERT INTO bimbingan (skripsi_id, mahasiswa_id, dosen_id, subjek, pesan, status)
    VALUES (?, ?, ?, ?, ?, 'menunggu')
  `, [skripsi.id, req.user.id, +dosen_id, subjek, pesan || null]);
  await runSql("UPDATE skripsi SET status='dikirim', updated_at=NOW() WHERE id=?", [skripsi.id]);
  // Simpan pesan awal sebagai revisi pertama, agar tampil di thread & badge unread dosen ikut terhitung
  if (pesan) {
    await runSql('INSERT INTO revisi (bimbingan_id, sender_id, sender_role, type, content) VALUES (?, ?, ?, ?, ?)',
      [info.insertId, req.user.id, 'mahasiswa', 'komentar', String(pesan)]);
  }
  notify('bimbingan', [+dosen_id].concat(await adminIds()), {
    bimbingan_id: info.insertId, skripsi_id: skripsi.id,
    message: 'Permintaan bimbingan baru dari ' + req.user.name + ': ' + (subjek || ''),
  });

  res.status(201).json({ data: await getRow('SELECT * FROM bimbingan WHERE id = ?', [info.insertId]), message: 'Permintaan bimbingan dikirim.' });
}));

// Daftar bimbingan
router.get('/', requireAuth, ah(async (req, res) => {
  const unreadSql = `(SELECT COUNT(*) FROM revisi r
      WHERE r.bimbingan_id = b.id AND r.sender_id <> ?
        AND r.id > COALESCE((SELECT last_revisi_id FROM user_seen us WHERE us.user_id = ? AND us.bimbingan_id = b.id), 0)) AS unread`;
  let rows;
  if (req.user.role === 'mahasiswa') {
    rows = await getRows(`
      SELECT b.*, s.judul, u.name AS dosen_name, u.nim_nip AS nip, ${unreadSql}
      FROM bimbingan b JOIN skripsi s ON s.id = b.skripsi_id JOIN users u ON u.id = b.dosen_id
      WHERE b.mahasiswa_id = ? ORDER BY b.updated_at DESC
    `, [req.user.id, req.user.id, req.user.id]);
  } else {
    rows = await getRows(`
      SELECT b.*, s.judul, u.name AS mahasiswa_name, u.nim_nip AS nim, du.name AS dosen_name, ${unreadSql}
      FROM bimbingan b JOIN skripsi s ON s.id = b.skripsi_id
        JOIN users u ON u.id = b.mahasiswa_id JOIN users du ON du.id = b.dosen_id
      WHERE b.dosen_id = ? OR ? IN (SELECT id FROM users WHERE role='admin')
      ORDER BY b.updated_at DESC
    `, [req.user.id, req.user.id, req.user.id, req.user.id]);
  }
  res.json({ data: rows });
}));

// Detail bimbingan + riwayat revisi
router.get('/:id', requireAuth, ah(async (req, res) => {
  const b = await getRow('SELECT * FROM bimbingan WHERE id = ?', [+req.params.id]);
  if (!b) return res.status(404).json({ error: 'Bimbingan tidak ditemukan' });
  if (!hasAccess(b, req.user)) return res.status(403).json({ error: 'Tidak berhak mengakses bimbingan ini' });

  const skripsi = await getRow('SELECT s.*, u.name AS mahasiswa_name, u.nim_nip FROM skripsi s JOIN users u ON u.id = s.user_id WHERE s.id = ?', [b.skripsi_id]);
  const dosen = await getRow('SELECT id, name, nim_nip FROM users WHERE id = ?', [b.dosen_id]);
  const revisi = await getRows(`
    SELECT r.*, u.name AS sender_name, f.original_name AS attachment_name, f.id AS file_id, f.file_type, f.version
    FROM revisi r LEFT JOIN users u ON u.id = r.sender_id LEFT JOIN files f ON f.id = r.file_id
    WHERE r.bimbingan_id = ? ORDER BY r.created_at
  `, [b.id]);
  const unread = (await getRow(`
    SELECT COUNT(*) AS c FROM revisi r
    WHERE r.bimbingan_id = ? AND r.sender_id <> ?
      AND r.id > COALESCE((SELECT last_revisi_id FROM user_seen us WHERE us.user_id = ? AND us.bimbingan_id = ?), 0)
  `, [b.id, req.user.id, req.user.id, b.id])).c;

  res.json({ data: { bimbingan: b, skripsi, dosen, revisi, unread } });
}));

// Tandai bimbingan sudah dibaca oleh user yang sedang membuka percakapan
router.post('/:id/seen', requireAuth, ah(async (req, res) => {
  const b = await getRow('SELECT * FROM bimbingan WHERE id = ?', [+req.params.id]);
  if (!b) return res.status(404).json({ error: 'Bimbingan tidak ditemukan' });
  if (!hasAccess(b, req.user)) return res.status(403).json({ error: 'Tidak berhak mengakses bimbingan ini' });
  await runSql(`
    INSERT INTO user_seen (user_id, bimbingan_id, last_revisi_id)
    VALUES (?, ?, (SELECT COALESCE(MAX(id), 0) FROM revisi WHERE bimbingan_id = ?))
    ON DUPLICATE KEY UPDATE last_revisi_id = (SELECT COALESCE(MAX(id), 0) FROM revisi WHERE bimbingan_id = ?)
  `, [req.user.id, b.id, b.id, b.id]);
  res.json({ ok: true });
}));

// Dosen menanggapi / memberi komentar
router.post('/:id/komentar', requireRole('dosen', 'admin'), ah(async (req, res) => {
  const { content } = req.body || {};
  if (!content) return res.status(400).json({ error: 'Isi komentar wajib diisi' });
  if (String(content).length > 5000) return res.status(400).json({ error: 'Komentar terlalu panjang (maks. 5000 karakter)' });
  const b = await getRow('SELECT * FROM bimbingan WHERE id = ?', [+req.params.id]);
  if (!b) return res.status(404).json({ error: 'Bimbingan tidak ditemukan' });
  if (!hasAccess(b, req.user)) return res.status(403).json({ error: 'Bukan dosen pembimbing untuk bimbingan ini' });

  const info = await runSql('INSERT INTO revisi (bimbingan_id, sender_id, sender_role, type, content) VALUES (?, ?, ?, ?, ?)',
    [b.id, req.user.id, 'dosen', 'komentar', content]);
  await runSql("UPDATE bimbingan SET status='diproses', updated_at=NOW() WHERE id=?", [b.id]);
  await runSql("UPDATE skripsi SET status='dalam_review', updated_at=NOW() WHERE id=?", [b.skripsi_id]);
  notify('bimbingan', [b.mahasiswa_id].concat(await adminIds()), {
    bimbingan_id: b.id, skripsi_id: b.skripsi_id,
    message: 'Dosen menanggapi bimbingan "' + b.subjek + '".',
  });

  res.status(201).json({ data: await getRow('SELECT * FROM revisi WHERE id = ?', [info.insertId]), message: 'Komentar terkirim.' });
}));

// Mahasiswa mengunggah revisi
// PENTING: cek kepemilikan bimbingan SEBELUM multer memproses file (hindari junk write ke disk)
router.post('/:id/revisi', requireRole('mahasiswa'), uploadLimiter, ah(async (req, res, next) => {
  const b = await getRow('SELECT * FROM bimbingan WHERE id = ?', [+req.params.id]);
  if (!b) return res.status(404).json({ error: 'Bimbingan tidak ditemukan' });
  if (b.mahasiswa_id !== req.user.id) return res.status(403).json({ error: 'Bukan pengaju bimbingan ini' });
  req.bimbingan = b;
  next();
}), upload.single('file'), ah(async (req, res) => {
  const b = req.bimbingan;
  const { content } = req.body || {};
  if (content && String(content).length > 5000) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: 'Catatan terlalu panjang (maks. 5000 karakter)' });
  }

  let fileId = null;
  if (req.file) {
    try {
      validateFileContent(req.file.path, req.file.originalname);
    } catch (e) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: e.message });
    }
    const latest = await getRow("SELECT MAX(version) AS v FROM files WHERE skripsi_id = ? AND file_type='revisi'", [b.skripsi_id]);
    const version = (latest.v || 0) + 1;
    const fileInfo = await runSql(`
      INSERT INTO files (skripsi_id, user_id, version, file_type, original_name, filename, mime, size)
      VALUES (?, ?, ?, 'revisi', ?, ?, ?, ?)
    `, [b.skripsi_id, req.user.id, version, req.file.originalname, req.file.filename, req.file.mimetype, req.file.size]);
    fileId = fileInfo.insertId;
    await runSql("UPDATE skripsi SET status='direvisi', updated_at=NOW() WHERE id=?", [b.skripsi_id]);
  }

  const info = await runSql('INSERT INTO revisi (bimbingan_id, sender_id, sender_role, type, content, file_id) VALUES (?, ?, ?, ?, ?, ?)',
    [b.id, req.user.id, 'mahasiswa', 'revisi', content || 'Revisi telah diunggah.', fileId]);
  await runSql("UPDATE bimbingan SET status='diproses', updated_at=NOW() WHERE id=?", [b.id]);
  notify('bimbingan', [b.dosen_id].concat(await adminIds()), {
    bimbingan_id: b.id, skripsi_id: b.skripsi_id,
    message: 'Mahasiswa mengunggah revisi pada "' + b.subjek + '".',
  });

  res.status(201).json({ data: await getRow('SELECT * FROM revisi WHERE id = ?', [info.insertId]), message: 'Revisi terkirim.' });
}));

// Dosen memvalidasi revisi
router.post('/:id/validasi', requireRole('dosen', 'admin'), ah(async (req, res) => {
  const { content, status } = req.body || {};
  if (content && String(content).length > 5000) {
    return res.status(400).json({ error: 'Catatan terlalu panjang (maks. 5000 karakter)' });
  }
  const b = await getRow('SELECT * FROM bimbingan WHERE id = ?', [+req.params.id]);
  if (!b) return res.status(404).json({ error: 'Bimbingan tidak ditemukan' });
  if (!hasAccess(b, req.user)) return res.status(403).json({ error: 'Bukan dosen pembimbing untuk bimbingan ini' });

  const finalStatus = status === 'ditolak' ? 'ditolak' : 'selesai';
  const skripsiStatus = finalStatus === 'selesai' ? 'disetujui' : 'ditolak';

  const info = await runSql('INSERT INTO revisi (bimbingan_id, sender_id, sender_role, type, content) VALUES (?, ?, ?, ?, ?)',
    [b.id, req.user.id, 'dosen', 'validasi', content || (finalStatus === 'selesai' ? 'Revisi disetujui.' : 'Revisi perlu diperbaiki lagi.')]);
  await runSql("UPDATE bimbingan SET status=?, updated_at=NOW() WHERE id=?", [finalStatus, b.id]);
  await runSql("UPDATE skripsi SET status=?, updated_at=NOW() WHERE id=?", [skripsiStatus, b.skripsi_id]);
  notify('bimbingan', [b.mahasiswa_id].concat(await adminIds()), {
    bimbingan_id: b.id, skripsi_id: b.skripsi_id,
    message: 'Revisi Anda pada "' + b.subjek + '" ' + (finalStatus === 'selesai' ? 'divalidasi dosen (Selesai).' : 'perlu diperbaiki lagi.'),
  });

  res.status(201).json({ data: await getRow('SELECT * FROM revisi WHERE id = ?', [info.insertId]), message: finalStatus === 'selesai' ? 'Revisi divalidasi & bimbingan ditutup.' : 'Bimbingan ditandai perbaikan lanjutan.' });
}));

module.exports = router;