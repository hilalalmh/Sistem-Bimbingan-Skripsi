// Helper API: token JWT + wrapper fetch + utils bersama
(function (global) {
  const TOKEN_KEY = 'sibing_token';
  const USER_KEY = 'sibing_user';

  function getToken() { return sessionStorage.getItem(TOKEN_KEY); }
  function setToken(t) { if (t) sessionStorage.setItem(TOKEN_KEY, t); else sessionStorage.removeItem(TOKEN_KEY); }
  function getUser() { try { return JSON.parse(sessionStorage.getItem(USER_KEY)); } catch { return null; } }
  function setUser(u) { if (u) sessionStorage.setItem(USER_KEY, JSON.stringify(u)); else sessionStorage.removeItem(USER_KEY); }

  async function api(path, opts = {}) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    const token = getToken();
    if (token) headers.Authorization = 'Bearer ' + token;
    let body;
    if (opts.body !== undefined && !(opts.body instanceof FormData)) {
      body = JSON.stringify(opts.body);
    } else {
      body = opts.body;
      // FormData: biarkan browser set multipart header
      if (body instanceof FormData) delete headers['Content-Type'];
    }
    const method = opts.method || (body !== undefined ? 'POST' : 'GET');
    const res = await fetch('/api' + path, { method, headers, body });
    let data = null;
    try { data = await res.json(); } catch { data = {}; }
    if (!res.ok) {
      if (res.status === 401) {
        setToken(null); setUser(null);
        if (!location.pathname.includes('login')) location.href = '/login';
      }
      const err = new Error(data.error || 'Terjadi kesalahan');
      err.status = res.status; err.data = data;
      throw err;
    }
    return data;
  }

  async function downloadFile(fileId) {
    const token = getToken();
    if (!token) { location.href = '/login'; return; }
    let res;
    try {
      res = await fetch(`/api/skripsi/files/${fileId}/download`, { headers: { Authorization: 'Bearer ' + token } });
    } catch { alert('Gagal terhubung ke server.'); return; }
    if (res.status === 401) { setToken(null); setUser(null); location.href = '/login'; return; }
    if (!res.ok) {
      let msg = 'Gagal mengunduh berkas.';
      try { const d = await res.json(); msg = d.error || msg; } catch {}
      alert(msg);
      return;
    }
    const blob = await res.blob();
    const cd = res.headers.get('Content-Disposition') || '';
    const m = cd.match(/filename\*?="?([^";]+)"?/i);
    const name = m ? decodeURIComponent(m[1]) : 'berkas-' + fileId;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }

  function fmtDate(s) {
    if (!s) return '-';
    const d = new Date(s);
    if (isNaN(d)) return s;
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"'"\/`]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '/': '&#47;', '`': '&#96;' }[c]));
  }

  function scoreColor(n) {
    if (n >= 85) return 'text-emerald-600';
    if (n >= 70) return 'text-amber-600';
    if (n >= 55) return 'text-orange-600';
    return 'text-red-600';
  }

  function scoreBg(n) {
    if (n >= 85) return '#059669';
    if (n >= 70) return '#d97706';
    if (n >= 55) return '#ea580c';
    return '#dc2626';
  }

  const ROLE_LABEL = { mahasiswa: 'Mahasiswa', dosen: 'Dosen Pembimbing', admin: 'Admin' };
  const STATUS_BADGE = {
    'menunggu': ['bg-amber-100 text-amber-800', 'Menunggu'],
    'diproses': ['bg-blue-100 text-blue-800', 'Diproses'],
    'selesai': ['bg-emerald-100 text-emerald-800', 'Selesai'],
    'ditolak': ['bg-red-100 text-red-800', 'Ditolak'],
    'draft': ['bg-gray-200 text-gray-700', 'Draft'],
    'dikirim': ['bg-blue-100 text-blue-800', 'Dikirim'],
    'dalam_review': ['bg-indigo-100 text-indigo-800', 'Dalam Review'],
    'direvisi': ['bg-amber-100 text-amber-800', 'Direvisi'],
    'disetujui': ['bg-emerald-100 text-emerald-800', 'Disetujui'],
  };

  function badge(status) {
    const b = STATUS_BADGE[status] || ['bg-gray-200 text-gray-700', status];
    return `<span class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${b[0]}">${esc(b[1])}</span>`;
  }

  async function initAuth(requiredRole) {
    const user = getUser();
    if (!user || !getToken()) { location.href = '/login'; return null; }
    // validasi token
    try {
      const me = await api('/auth/me');
      setUser(me.user);
      if (requiredRole && me.user.role !== requiredRole) {
        location.href = '/' + me.user.role;
        return null;
      }
      return me.user;
    } catch {
      location.href = '/login';
      return null;
    }
  }

  global.SiAPI = {
    getToken, setToken, getUser, setUser, api, downloadFile, fmtDate, esc, scoreColor, scoreBg,
    ROLE_LABEL, badge, initAuth, STATUS_BADGE,
  };
})(window);