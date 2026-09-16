const jwt = require('jsonwebtoken');
const { getRow, runSql } = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

function sign(payload, version = 0) {
  return jwt.sign({ ...payload, ver: version }, JWT_SECRET, { expiresIn: '7d', algorithm: 'HS256' });
}

async function authenticate(req, opts = {}) {
  if (req.user) return true;
  const header = req.headers.authorization || '';
  let token = header.startsWith('Bearer ') ? header.slice(7) : null;
  // SSE (EventSource) tak bisa mengirim header → izinkan token lewat query, khusus bila diminta
  if (!token && opts.allowQueryToken) token = req.query.token || null;
  if (!token) return false;
  try {
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    const user = await getRow("SELECT id, role, status, token_version FROM users WHERE id = ?", [decoded.id]);
    if (!user || user.status !== 'aktif' || (decoded.ver != null && user.token_version !== decoded.ver)) return false;
    decoded.role = user.role;
    req.user = decoded;
    return true;
  } catch {
    return false;
  }
}

function requireAuth(req, res, next) {
  authenticate(req).then((ok) => {
    if (!ok) return res.status(401).json({ error: 'Autentikasi diperlukan' });
    next();
  }).catch(() => res.status(401).json({ error: 'Autentikasi diperlukan' }));
}

function requireRole(...roles) {
  return (req, res, next) => {
    authenticate(req).then((ok) => {
      if (!ok) return res.status(401).json({ error: 'Autentikasi diperlukan' });
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({ error: 'Anda tidak memiliki akses ke sumber daya ini' });
      }
      next();
    }).catch(() => res.status(401).json({ error: 'Autentikasi diperlukan' }));
  };
}

async function bumpTokenVersion(userId) {
  await runSql('UPDATE users SET token_version = token_version + 1 WHERE id = ?', [userId]);
}

module.exports = { sign, authenticate, requireAuth, requireRole, bumpTokenVersion };
