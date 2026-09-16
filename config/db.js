const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

require('dotenv').config();

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = +(process.env.DB_PORT || 3306);
const DB_USER = process.env.DB_USER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const DB_NAME = process.env.DB_NAME || 'sibing';

// Fail-fast di produksi: jangan pernah berjalan dengan kredensial DB default
if (process.env.NODE_ENV === 'production' && (DB_USER === 'root' || !DB_PASSWORD)) {
  throw new Error('[FATAL] Kredensial DB belum diisi (DB_USER/DB_PASSWORD). Tolong set .env sebelum produksi.');
}

let pool = null;

function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME,
      waitForConnections: true,
      connectionLimit: 10,
      charset: 'utf8mb4_general_ci',
      dateStrings: true,
    });
  }
  return pool;
}

// Kembalikan pool (untuk penggunaan langsung bila diperlukan)
function getDb() {
  return getPool();
}

// Eksekusi & kembalikan semua baris
async function getRows(sql, params = []) {
  const [rows] = await getPool().execute(sql, params);
  return rows;
}

// Kembalikan satu baris atau null
async function getRow(sql, params = []) {
  const rows = await getRows(sql, params);
  return rows[0] ?? null;
}

// DML; kembalikan { insertId, affectedRows }
async function runSql(sql, params = []) {
  const [result] = await getPool().execute(sql, params);
  return { insertId: result.insertId, affectedRows: result.affectedRows };
}

// DDL idempoten untuk tabel pendukung yang ditambahkan setelah rilis awal.
// Dijalankan setiap boot (aman: CREATE TABLE IF NOT EXISTS) karena initSchema
// hanya mengeksekusi schema.sql bila tabel `users` belum ada.
const EXTRA_DDL = `
CREATE TABLE IF NOT EXISTS user_seen (
  user_id INT UNSIGNED NOT NULL,
  bimbingan_id INT UNSIGNED NOT NULL,
  last_revisi_id INT UNSIGNED NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, bimbingan_id),
  CONSTRAINT fk_us_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_us_bimbingan FOREIGN KEY (bimbingan_id) REFERENCES bimbingan(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS password_resets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pr_token (token_hash),
  CONSTRAINT fk_pr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
`;

// Jalankan pernyataan DDL di db/schema.sql bila tabel belum ada (idempoten)
async function initSchema() {
  const hasTable = await connHasTable('users');
  const conn = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    multipleStatements: true,
    charset: 'utf8mb4_general_ci',
  });
  try {
    if (!hasTable) {
      const sql = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
      await conn.query(sql);
    }
    await conn.query(EXTRA_DDL);
    // Kolom token_version untuk pencabutan JWT (idempoten)
    const [cols] = await conn.query(
      "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users'",
      [DB_NAME]
    );
    if (!cols.some((c) => c.COLUMN_NAME === 'token_version')) {
      await conn.query('ALTER TABLE users ADD COLUMN token_version INT UNSIGNED NOT NULL DEFAULT 0');
    }
  } finally {
    await conn.end();
  }
}

async function connHasTable(name) {
  const [rows] = await getPool().query(
    "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?",
    [DB_NAME, name]
  );
  return rows.length > 0;
}

async function closeDb() {
  if (pool) {
    try { await pool.end(); } catch {}
    pool = null;
  }
}

module.exports = { getDb, getRow, getRows, runSql, initSchema, closeDb, DB_HOST, DB_PORT, DB_USER, DB_NAME };