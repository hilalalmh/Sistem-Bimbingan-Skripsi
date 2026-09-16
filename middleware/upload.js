const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = rateLimit;

const uploadDir = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => {
    // Buang karakter berbahaya: non [a-zA-Z0-9._-] → '_'; khususnya '..' untuk cegah traversal
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.\./g, '_');
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}-${safe}`);
  },
});

const ALLOWED_EXTS = ['.docx', '.pdf'];

class UploadError extends Error {}

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024, files: 1, fields: 10, parts: 15 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTS.includes(ext)) {
      return cb(new UploadError('Hanya berkas .docx dan .pdf yang diizinkan'));
    }
    cb(null, true);
  },
});

// Batas unggahan per user per 15 menit (cek kepemilikan dilakukan di route sebelum multer)
const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: ipKeyGenerator((req) => (req.user ? 'u' + req.user.id : 'anon'), { ipv6: true }),
  message: { error: 'Terlalu banyak unggahan. Coba lagi dalam 15 menit.' },
});

// Jamin path berkas tetap berada di dalam uploadDir (cegah traversal pada pembacaan ulang)
function safeFilePath(filename) {
  if (!filename || !/^[\w.@-]+$/.test(path.basename(String(filename)))) return null;
  const base = path.resolve(uploadDir);
  const p = path.resolve(base, String(filename));
  if (p !== base && !p.startsWith(base + path.sep)) return null;
  return p;
}

// Validasi isi berkas (magic bytes) setelah tersimpan di disk
function validateFileContent(filePath, originalName) {
  const ext = path.extname(originalName).toLowerCase();
  const fd = fs.openSync(filePath, 'r');
  const buf8 = Buffer.alloc(8);
  fs.readSync(fd, buf8, 0, 8, 0);
  fs.closeSync(fd);
  if (ext === '.pdf') {
    if (buf8.toString('ascii', 0, 5) !== '%PDF-') throw new Error('Berkas bukan PDF yang valid');
    // Tolak PDF ber-javascript/action otomatis/launch (vektor eksploitasi umum)
    const buf = fs.readFileSync(filePath);
    const low = buf.toString('latin1');
    for (const pat of ['/JavaScript', '/OpenAction', '/Launch']) {
      if (low.includes(pat)) throw new Error('PDF mengandung konten berisiko (JavaScript/Launch)');
    }
  } else if (ext === '.docx') {
    // ZIP signature PK\x03\x04
    if (buf8[0] !== 0x50 || buf8[1] !== 0x4b) throw new Error('Berkas bukan DOCX yang valid');
    // Pastikan benar OOXML (ada [Content_Types].xml + word/document.xml di daftar zip)
    const buf = fs.readFileSync(filePath);
    const low = buf.toString('latin1');
    if (!low.includes('[Content_Types].xml') || !low.includes('word/document.xml')) {
      throw new Error('Berkas bukan DOCX yang valid');
    }
  }
}

module.exports = { upload, uploadLimiter, validateFileContent, safeFilePath, uploadDir, ALLOWED_EXTS, UploadError };