// UI bersama: shell navbar, toast, modal, spinner, dan renderer laporan AI
(function (global) {
  const A = global.SiAPI;

  function toast(message, type = 'info') {
    const colors = {
      info: 'bg-gray-800', success: 'bg-emerald-600', error: 'bg-red-600', warning: 'bg-amber-600',
    };
    const t = document.createElement('div');
    t.className = `fixed top-4 right-4 z-[100] ${colors[type]} text-white px-4 py-3 rounded-xl shadow-lg text-sm font-medium max-w-sm animate-[fadeIn_.3s]`;
    t.textContent = message;
    document.body.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; setTimeout(() => t.remove(), 400); }, 3500);
    return t;
  }

  function confirmDialog({ title, message, okText = 'Ya, lanjutkan', danger = true }) {
    return new Promise((resolve) => {
      const wrap = document.createElement('div');
      wrap.className = 'fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4';
      wrap.onclick = (e) => { if (e.target === wrap) { wrap.remove(); resolve(false); } };
      wrap.innerHTML = `
        <div class="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-sm">
          <h3 class="text-lg font-bold text-gray-900">${A.esc(title)}</h3>
          <p class="mt-2 text-sm text-gray-600">${A.esc(message)}</p>
          <div class="mt-5 flex justify-end gap-2">
            <button class="btn-cancel px-4 py-2 rounded-lg text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200">Batal</button>
            <button class="btn-ok px-4 py-2 rounded-lg text-sm font-medium text-white ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-indigo-600 hover:bg-indigo-700'}">${A.esc(okText)}</button>
          </div>
        </div>`;
      wrap.querySelector('.btn-cancel').onclick = () => { wrap.remove(); resolve(false); };
      wrap.querySelector('.btn-ok').onclick = () => { wrap.remove(); resolve(true); };
      document.body.appendChild(wrap);
    });
  }

  function openModal({ title, body, onOpen }) {
    const wrap = document.createElement('div');
    wrap.className = 'fixed inset-0 z-[95] flex items-center justify-center bg-black/40 p-4 overflow-y-auto';
    wrap.onclick = (e) => { if (e.target === wrap) { wrap.remove(); } };
    wrap.innerHTML = `
      <div class="bg-white rounded-2xl shadow-2xl w-full max-w-lg my-8">
        <div class="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 class="text-lg font-bold text-gray-900">${A.esc(title)}</h3>
          <button class="btn-close text-gray-400 hover:text-gray-600 text-2xl leading-none">&times;</button>
        </div>
        <div class="modal-body px-6 py-5"></div>
      </div>`;
    wrap.querySelector('.btn-close').onclick = () => wrap.remove();
    wrap.querySelector('.modal-body').innerHTML = body;
    document.body.appendChild(wrap);
    wrap.style.display = 'flex';
    if (onOpen) onOpen(wrap);
    return wrap;
  }

  // Renderer laporan AI (checklist-style)
  function renderReport(report) {
    if (!report) return '<p class="text-sm text-gray-500">Belum ada laporan.</p>';
    const cats = [
      { key: 'grammar', label: 'Ejaan & Tata Bahasa', icon: 'ABC' },
      { key: 'structure', label: 'Struktur Bab', icon: 'III' },
      { key: 'format', label: 'Format Penulisan', icon: 'Pg' },
      { key: 'references', label: 'Sitasi & Daftar Pustaka', icon: '&s' },
    ];
    const score = report.scores || {};
    const catHtml = cats.map((c) => `
      <div class="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 px-4 py-3">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-[10px] font-bold text-indigo-600">${c.icon}</div>
          <span class="text-sm font-medium text-gray-700">${c.label}</span>
        </div>
        <span class="text-lg font-extrabold ${A.scoreColor(score[c.key])}">${score[c.key] ?? '-'}</span>
      </div>`).join('');

    const items = (report.checklist || []).map((it) => {
      const sevCls = it.severity === 'tinggi' ? 'text-red-500' : it.severity === 'sedang' ? 'text-amber-600' : 'text-gray-400';
      const sev = it.severity ? `<span class="ml-2 text-[10px] font-semibold uppercase tracking-wide ${sevCls}">${A.esc(it.severity)}</span>` : '';
      const note = it.note ? `<p class="text-xs text-emerald-700 mt-1"><span class="font-semibold">Saran:</span> ${A.esc(it.note)}</p>` : '';
      const checked = it.ok
        ? `<span class="w-5 h-5 rounded border border-emerald-500 bg-emerald-500 text-white flex items-center justify-center text-xs">✓</span>`
        : `<span class="w-5 h-5 rounded border-2 border-red-300 flex items-center justify-center text-xs text-red-400">✕</span>`;
      return `<li class="flex gap-3 py-2.5 border-b border-gray-50 last:border-0">
        ${checked}
        <div class="text-sm text-gray-700">${A.esc(it.item)}${sev}${note}</div>
      </li>`;
    }).join('') || '<li class="text-sm text-gray-500 py-2">Tidak ada temuan.</li>';

    const summary = report.summary ? `<p class="text-sm text-gray-700 leading-relaxed">${A.esc(report.summary)}</p>` : '';
    const used = report.aiUsed || (report.provider === 'openai' ? { openai: true, languagetool: false, gemini: false }
      : report.provider === 'mixed' ? { openai: true, languagetool: true, gemini: false }
      : report.provider === 'languagetool' ? { languagetool: true } : {});
    const isAdmin = window.SiAPI?.getUser()?.role === 'admin';
    let provider = '';
    if (isAdmin) {
      const badges = [];
      if (used.openai) badges.push('<span class="bg-purple-100 text-purple-700">AI (OpenAI)</span>');
      if (used.gemini) badges.push('<span class="bg-teal-100 text-teal-700">AI (Gemini)</span>');
      if (used.languagetool) badges.push('<span class="bg-blue-100 text-blue-700">LanguageTool</span>');
      if (badges.length === 0) badges.push('<span class="bg-gray-100 text-gray-600">Analisis Offline</span>');
      provider = badges.join(' ');
    }

    return `
      <div>
        <div class="flex flex-wrap items-center gap-2 mb-3">
          ${provider}
          <span class="text-xs text-gray-500">${A.esc(report.filename || '')}</span>
          ${report.metadata && report.metadata.words ? `<span class="text-xs text-gray-500">· ±${report.metadata.words} kata</span>` : ''}
          ${report.metadata && report.metadata.sections ? `<span class="text-xs text-gray-500">· ${report.metadata.sections.length} bab terdeteksi</span>` : ''}
        </div>
        ${summary ? `<div class="rounded-xl bg-indigo-50 border border-indigo-100 px-4 py-3 mb-4">${summary}</div>` : ''}
        <div class="grid grid-cols-2 gap-2 mb-4">${catHtml}</div>
        <h4 class="text-sm font-bold text-gray-900 mb-1">Checklist Temuan</h4>
        <ul>${items}</ul>
      </div>`;
  }

  function spinner(text = 'Memproses...') {
    const wrap = document.createElement('div');
    wrap.className = 'fixed inset-0 z-[99] flex flex-col items-center justify-center bg-black/30 backdrop-blur-[2px]';
    wrap.innerHTML = `
      <div class="bg-white rounded-2xl shadow-xl px-8 py-6 flex flex-col items-center gap-3">
        <div class="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
        <p class="text-sm font-medium text-gray-700">${A.esc(text)}</p>
      </div>`;
    document.body.appendChild(wrap);
    return () => wrap.remove();
  }

  // Modal ganti password sendiri (dipanggil dari shell)
  function openGantiPassword() {
    const wrap = openModal({
      title: 'Ubah Password',
      body: `<form id="gantiPassForm" class="space-y-4">
        <p class="text-sm text-gray-500">Masukkan password lama untuk verifikasi. Setelah diubah, Anda akan diminta masuk kembali.</p>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1.5">Password Lama</label>
          <input name="password_lama" type="password" required autocomplete="current-password" class="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1.5">Password Baru (min. 8 karakter)</label>
          <input name="password_baru" type="password" required minlength="8" autocomplete="new-password" class="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1.5">Ulangi Password Baru</label>
          <input name="konfirmasi" type="password" required minlength="8" autocomplete="new-password" class="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        </div>
        <button type="submit" class="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl px-4 py-3 text-sm">Simpan Password</button>
      </form>`,
    });
    wrap.querySelector('#gantiPassForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type=submit]');
      const baru = e.target.password_baru.value;
      if (baru !== e.target.konfirmasi.value) { toast('Konfirmasi password tidak cocok.', 'error'); return; }
      btn.disabled = true; btn.textContent = 'Menyimpan...';
      try {
        await A.api('/auth/ganti-password', { method: 'POST', body: { password_lama: e.target.password_lama.value, password_baru: baru } });
        toast('Password berhasil diubah. Silakan masuk kembali.', 'success');
        setTimeout(() => { A.setToken(null); A.setUser(null); location.href = '/login'; }, 1400);
      } catch (err) { toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Simpan Password'; }
    });
  }

  let sseSource = null;
  let sseHandler = null;
  // Sambungkan ke notifikasi real-time; handler dipanggil utk tiap event { event, message, ... }
  function startSse(handler) {
    sseHandler = handler;
    if (sseSource || !document.body) return;
    const token = A.getToken();
    if (!token) return;
    try {
      const es = new EventSource('/api/notifications/stream?token=' + encodeURIComponent(token));
      sseSource = es;
      es.addEventListener('message', (e) => {
        try { const d = JSON.parse(e.data || '{}'); if (sseHandler) sseHandler(d); } catch (err) {}
      });
      es.onerror = () => {
        es.close();
        if (sseSource === es) sseSource = null;
        setTimeout(() => { if (!sseSource && A.getToken()) startSse(sseHandler); }, 5000);
      };
    } catch { sseSource = null; }
  }
  function stopSse() { if (sseSource) { sseSource.close(); sseSource = null; } }

  // Sedang mengetik di input? (hindari me-render ulang yang mengganggu)
  function isTyping() {
    const a = document.activeElement;
    return !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT'));
  }

  // Render shell (navbar + sidebar) untuk halaman dashboard
  const NAV_ITEMS = {
    mahasiswa: [
      { id: 'dashboard', label: 'Dashboard', icon: 'M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10' },
      { id: 'skripsi', label: 'Skripsi & Analisis AI', icon: 'M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1' },
      { id: 'bimbingan', label: 'Bimbingan', icon: 'M8 10h8M8 14h5M12 3l6 3v12H6V6l6-3z' },
    ],
    dosen: [
      { id: 'dashboard', label: 'Dashboard', icon: 'M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10' },
      { id: 'bimbingan', label: 'Bimbingan & Validasi', icon: 'M8 10h8M8 14h5M12 3l6 3v12H6V6l6-3z' },
    ],
admin: [
      { id: 'dashboard', label: 'Ringkasan', icon: 'M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10' },
      { id: 'users', label: 'Kelola Pengguna', icon: 'M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87M16 4h2a4 4 0 010 8h-2M8 4H6a4 4 0 000 8h2M12 7a4 4 0 11-8 0 4 4 0 018 0z' },
      { id: 'skripsi', label: 'Skripsi', icon: 'M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1' },
      { id: 'pembimbing', label: 'Penugasan Pembimbing', icon: 'M12 14l9-5-9-5-9 5 9 5zM12 14l6.16-3.42M12 14v6m0 0l3-2m-3 2l-3-2' },
      { id: 'config', label: 'Konfigurasi & API', icon: 'M10.3 4.3a2 2 0 013.4 0l.7 1.2a2 2 0 002.8.8l1.2-.7a2 2 0 012.8 2.8l-.7 1.2a2 2 0 00.8 2.8l1.2.7a2 2 0 010 3.4l-1.2.7a2 2 0 00-.8 2.8l.7 1.2a2 2 0 01-2.8 2.8l-1.2-.7a2 2 0 00-2.8.8l-.7 1.2a2 2 0 01-3.4 0l-.7-1.2a2 2 0 00-2.8-.8l-1.2.7a2 2 0 01-2.8-2.8l.7-1.2a2 2 0 00-.8-2.8l-1.2-.7a2 2 0 010-3.4l1.2-.7a2 2 0 00.8-2.8l-.7-1.2a2 2 0 012.8-2.8l1.2.7a2 2 0 002.8-.8l.7-1.2z' },
    ],
  };

  const NAV_LABELS = { dashboard: 'Dashboard', skripsi: 'Skripsi & Analisis AI', bimbingan: 'Bimbingan', users: 'Kelola Pengguna', pembimbing: 'Penugasan Pembimbing', config: 'Konfigurasi & API' };

  function shell(user, active, title) {
    const items = NAV_ITEMS[user.role] || [];
    const desktop = items.length ? `<aside class="hidden lg:flex flex-col w-64 bg-white border-r border-gray-200 shrink-0">
      <div class="h-16 flex items-center gap-2 px-6 border-b border-gray-100">
        <div class="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-extrabold text-sm">SB</div>
        <span class="font-bold text-gray-900">SiBing</span>
      </div>
      <nav class="flex-1 p-4 space-y-1">
        ${items.map((i) => `
          <button onclick="SiUI.navigate('${i.id}')" data-nav="${i.id}" class="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${i.id === active ? 'bg-indigo-50 text-indigo-700' : 'text-gray-600 hover:bg-gray-50'}">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${i.icon}"/></svg>
            ${i.label}
          </button>`).join('')}
      </nav>
      <div class="p-4 border-t border-gray-100">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-sm">${A.esc((user.name || '?')[0])}</div>
          <div class="min-w-0">
            <p class="text-sm font-semibold text-gray-900 truncate">${A.esc(user.name)}</p>
            <p class="text-xs text-gray-500">${A.ROLE_LABEL[user.role]}</p>
          </div>
        </div>
        <button onclick="SiUI.openGantiPassword()" class="mt-3 w-full text-center text-xs font-medium text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg px-3 py-1.5">Ubah Password</button>
        <button onclick="SiUI.logout()" class="mt-1.5 w-full text-center text-xs font-medium text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 rounded-lg px-3 py-1.5">Keluar</button>
      </div>
    </aside>` : '';

    const mobile = `<div class="fixed inset-0 z-50 lg:hidden hidden" id="mobileMenu">
        <div class="absolute inset-0 bg-black/40" onclick="SiUI.toggleMobile()"></div>
        <div class="absolute left-0 top-0 bottom-0 w-72 bg-white shadow-2xl flex flex-col">
          <div class="h-16 flex items-center justify-between px-5 border-b border-gray-100">
            <span class="font-bold text-gray-900">SiBing</span>
            <button onclick="SiUI.toggleMobile()" class="text-gray-400 text-2xl">&times;</button>
          </div>
          <nav class="flex-1 p-4 space-y-1">
            ${items.map((i) => `<button onclick="SiUI.navigate('${i.id}')" class="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ${i.id === active ? 'bg-indigo-50 text-indigo-700' : 'text-gray-600 hover:bg-gray-50'}">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${i.icon}"/></svg>${i.label}</button>`).join('')}
          </nav>
          <div class="p-4 border-t border-gray-100 space-y-2">
            <p class="text-sm font-semibold text-gray-900">${A.esc(user.name)}</p>
            <button onclick="SiUI.openGantiPassword()" class="w-full text-center text-sm font-medium text-indigo-600 bg-indigo-50 rounded-lg px-3 py-2">Ubah Password</button>
            <button onclick="SiUI.logout()" class="w-full text-center text-sm font-medium text-red-600 bg-red-50 rounded-lg px-3 py-2">Keluar</button>
          </div>
        </div>
      </div>`;

    document.getElementById('app').innerHTML = `
      <div class="min-h-screen bg-gray-50 flex">
        ${mobile}
        ${desktop}
        <div class="flex-1 flex flex-col min-w-0">
          <header class="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-4 lg:px-6 sticky top-0 z-40">
            <div class="flex items-center gap-3">
              <button onclick="SiUI.toggleMobile()" class="lg:hidden text-gray-600"><svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" d="M4 6h16M4 12h16M4 18h16"/></svg></button>
              <h1 class="text-base lg:text-lg font-bold text-gray-900">${A.esc(title || (NAV_LABELS[active] || 'Dashboard'))}</h1>
            </div>
            <div class="flex items-center gap-3">
              <span class="hidden sm:inline-flex items-center gap-2 text-xs font-medium text-gray-500 bg-gray-100 rounded-full px-3 py-1">
                <span class="w-2 h-2 rounded-full bg-emerald-500"></span> ${A.ROLE_LABEL[user.role]}
              </span>
              <button onclick="SiUI.logout()" class="sm:hidden text-xs font-medium text-red-600">Keluar</button>
            </div>
          </header>
          <main id="content" class="flex-1 p-4 lg:p-8 max-w-6xl w-full mx-auto"></main>
        </div>
      </div>`;
  }

  function navigate(id) {
    const user = A.getUser();
    if (!user) return location.href = '/login';
    const base = {};
    base.mahasiswa = 'mahasiswa'; base.dosen = 'dosen'; base.admin = 'admin';
    const needs = { dashboard: '*', skripsi: '*', bimbingan: '*', users: 'admin', pembimbing: 'admin', config: 'admin' };
    const page = base[user.role];
    if (page && (needs[id] === '*' || needs[id] === user.role)) {
      location.href = `/${page}#${id}`;
    }
  }

  function logout() {
    A.setToken(null); A.setUser(null);
    location.href = '/login';
  }

  function toggleMobile() {
    const m = document.getElementById('mobileMenu');
    if (m) m.classList.toggle('hidden');
  }

  function emptyState(icon, text, action) {
    return `<div class="text-center py-12">
      <div class="w-16 h-16 mx-auto rounded-2xl bg-gray-100 flex items-center justify-center mb-4 text-gray-300">
        ${icon || `<svg class="w-8 h-8" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>`}
      </div>
      <p class="text-sm text-gray-500">${text}</p>
      ${action || ''}
    </div>`;
  }

  // Combobox: input yang bisa diketik untuk mencari, hasil pilihan disimpan ke hidden input (data-target)
  function searchSelect(inputSel, items, opts = {}) {
    const input = document.querySelector(inputSel);
    if (!input) return;
    const wrap = input.parentElement;
    const hidden = document.querySelector(input.dataset.target);
    const list = document.createElement('div');
    list.className = 'absolute z-[60] left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg hidden';
    wrap.style.position = 'relative';
    const arrow = document.createElement('span');
    arrow.className = 'absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none';
    arrow.textContent = '▾';
    wrap.appendChild(arrow);
    wrap.appendChild(list);
    let activeId = null;
    const renderList = (q) => {
      const needle = String(q || '').toLowerCase().trim();
      const filtered = items.filter((it) => !needle || String(it.label).toLowerCase().includes(needle));
      list.innerHTML = filtered.length
        ? filtered.map((o) => `<button type="button" data-id="${o.value}" class="w-full text-left px-4 py-2.5 text-sm flex items-center gap-2 hover:bg-indigo-50 transition ${o.value === activeId ? 'bg-indigo-50 text-indigo-700' : 'text-gray-700'}">
            <span class="min-w-0 truncate">${A.esc(o.label)}</span>
            ${o.sub ? `<span class="ml-auto shrink-0 text-xs text-gray-400">${A.esc(o.sub)}</span>` : ''}
            ${o.value === activeId ? '<span class="ml-auto shrink-0 text-xs text-emerald-600 font-semibold">✓</span>' : ''}
          </button>`).join('')
        : `<div class="px-4 py-3 text-xs text-gray-400">Tidak ditemukan</div>`;
    };
    const open = () => { if (!items.length) return; renderList(input.value); list.classList.remove('hidden'); };
    const close = () => list.classList.add('hidden');
    input.addEventListener('focus', open);
    input.addEventListener('input', () => {
      activeId = null;
      if (hidden) hidden.value = '';
      if (input.value.trim() === '') { close(); return; }
      renderList(input.value);
      list.classList.remove('hidden');
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Enter') e.preventDefault();
    });
    list.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-id]');
      if (!btn) return;
      activeId = Number(btn.dataset.id);
      const item = items.find((o) => o.value === activeId);
      if (hidden) hidden.value = activeId;
      input.value = item ? item.label : input.value;
      close();
      if (opts.onSelect) opts.onSelect(item);
    });
    document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) close(); });
  }

  // Tampilan percakapan bimbingan full-width (bukan modal)
  // ctx: { id, subjek, status, judul, opponentName, opponentSub, thread[], files[], analysis|null, finished, isStudent }
  // opts: { back(), sendRevisi({content,file}), sendKomentar(content), validasi(), tolak(), reload(), poll() }
  function chatThreadHtml(thread) {
    if (!thread.length) return '<p class="text-center text-sm text-gray-400 py-8">Belum ada percakapan. Mulailah dengan mengirim pesan.</p>';
    return thread.map((rv) => {
      const fileEl = rv.fileId ? `<button onclick="SiAPI.downloadFile(${rv.fileId})" class="mt-2 inline-flex items-center gap-2 text-xs font-semibold bg-white border border-gray-200 rounded-lg px-3 py-2 text-gray-700 hover:border-indigo-300 cursor-pointer">
        ⬇ ${A.esc(rv.fileName)} · v${rv.version}</button>` : '';
      const typeTag = rv.type !== 'komentar' ? `<span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${rv.type === 'validasi' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}">${rv.type}</span>` : '';
      return `<div class="flex ${rv.fromStudent ? 'justify-end' : 'justify-start'}">
        <div class="max-w-[85%] lg:max-w-[75%] ${rv.fromStudent ? 'bg-indigo-600 text-white' : 'bg-white border border-gray-100 text-gray-800'} rounded-2xl px-4 py-3 shadow-sm">
          <div class="flex items-center gap-2 text-[11px] ${rv.fromStudent ? 'text-indigo-200' : 'text-gray-400'}">
            <span class="font-semibold ${rv.fromStudent ? 'text-indigo-100' : 'text-gray-600'}">${A.esc(rv.name)}</span><span>·</span><span>${A.fmtDate(rv.date)}</span>${typeTag}
          </div>
          <p class="text-sm mt-1.5 leading-relaxed whitespace-pre-wrap">${A.esc(rv.content)}</p>
          ${fileEl}
        </div>
      </div>`;
    }).join('');
  }

  function chatLayoutInto(el, ctx, opts) {
    const isStudent = ctx.isStudent;
    const filesBox = ctx.files.length ? ctx.files.map((f) => `
      <button onclick="SiAPI.downloadFile(${f.id})" class="flex items-center gap-2 w-full text-left text-xs bg-gray-50 hover:bg-gray-100 border border-gray-100 rounded-lg px-3 py-2 text-gray-700 cursor-pointer transition">
        <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1M12 4v12m0 0l-4-4m4 4l4-4"/></svg>
        <span class="truncate">${A.esc(f.original_name)} (v${f.version})</span>
      </button>`).join('') : '<p class="text-xs text-gray-400">Tidak ada berkas terunggah.</p>';

    const analysisBox = ctx.analysis
      ? `<div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <div class="flex items-center justify-between">
            <h4 class="text-sm font-bold text-gray-800">Laporan Analisis AI</h4>
            <span class="text-lg font-extrabold ${A.scoreColor(ctx.analysis.overall)}">${ctx.analysis.overall}</span>
          </div>
          <p class="text-xs text-gray-400 mt-1">Dianalisis ${A.fmtDate(ctx.analysis.analyzed_at)} · gunakan sebagai bahan evaluasi awal.</p>
          <details class="mt-2">
            <summary class="cursor-pointer text-sm font-medium text-violet-700">Lihat checklist temuan</summary>
            <div class="mt-2 bg-white rounded-xl p-3 border border-violet-100">${renderReport(ctx.analysis.report)}</div>
          </details>
          ${ctx.analysis.id ? `<a href="/report.html?analysis=${ctx.analysis.id}" target="_blank" class="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 bg-violet-50 hover:bg-violet-100 rounded-lg px-3 py-2 cursor-pointer">🖨 Cetak Laporan</a>` : ''}
        </div>`
      : `<div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <p class="text-xs text-amber-600 bg-amber-50 rounded-xl p-3">Belum ada analisis AI. Mahasiswa bisa menjalankan analisis dari halamannya.</p>
        </div>`;

    const left = `
      <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
        <div class="flex flex-wrap items-center gap-2" id="chatBadgeLeft">${A.badge(ctx.status)}</div>
        <p class="text-sm font-semibold text-gray-900 mt-2 leading-snug">${A.esc(ctx.judul)}</p>
        <div class="mt-1 flex items-center gap-1.5 text-xs text-gray-500">
          <span class="font-semibold text-gray-600">${isStudent ? 'Dosen Pembimbing:' : 'Mahasiswa:'}</span>
          <span>${A.esc(ctx.opponentName)}</span>
        </div>
        <p class="text-xs text-gray-400 mt-0.5">${A.esc(ctx.opponentSub || '')}</p>
      </div>
      ${analysisBox}
      <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
        <h4 class="text-sm font-bold text-gray-700 mb-2">Naskah & Berkas</h4>
        <div class="space-y-2">${filesBox}</div>
      </div>`;

    const threadHtml = chatThreadHtml(ctx.thread);

    const composer = isStudent
      ? (ctx.finished
          ? `<div class="bg-emerald-50 rounded-xl p-3 text-sm text-emerald-700 text-center font-medium">Bimbingan ini sudah diselesaikan &amp; revisi sudah divalidasi dosen. Riwayat tersimpan sebagai audit trail.</div>`
          : `<form id="chatComposer" class="space-y-2">
              <textarea name="content" rows="2" placeholder="Tulis catatan revisi atau perbaikan..." class="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"></textarea>
              <div id="chatDropzone" class="border-2 border-dashed border-indigo-200 bg-indigo-50/50 hover:border-indigo-400 hover:bg-indigo-50 rounded-xl px-4 py-3 text-center cursor-pointer transition">
                <div class="flex items-center justify-center gap-2">
                  <svg class="w-4 h-4 text-indigo-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1M12 4v12m0 0l-4-4m4 4l4-4"/></svg>
                  <p id="chatDropzoneText" class="text-xs font-medium text-gray-600">Letakkan berkas di sini atau <span class="text-indigo-600 font-semibold">klik untuk memilih</span></p>
                </div>
                <p class="text-[10px] text-gray-400 mt-0.5">.docx atau .pdf · maks 25 MB</p>
              </div>
              <input type="file" name="file" accept=".docx,.pdf" class="hidden" />
              <button type="submit" class="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl px-5 py-2.5 text-sm transition">Kirim Revisi</button>
            </form>`)
      : (ctx.finished
          ? `<div class="bg-gray-50 rounded-xl p-3 text-sm text-gray-600 text-center font-medium">Status bimbingan: <b>${A.esc(ctx.status)}</b>. Riwayat tersimpan sebagai audit trail.</div>`
          : `<div class="space-y-2">
              <form id="chatComposer" class="space-y-2">
                <textarea name="content" rows="2" required placeholder="Tulis komentar / arahan perbaikan untuk mahasiswa..." class="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"></textarea>
                <button type="submit" class="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl px-4 py-2.5 text-sm transition">Kirim Komentar</button>
              </form>
              <div class="grid grid-cols-2 gap-2">
                <button id="btnValidasi" class="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl px-4 py-2.5 text-sm transition">Validasi Revisi</button>
                <button id="btnTolak" class="bg-red-50 hover:bg-red-100 text-red-600 font-semibold rounded-xl px-4 py-2.5 text-sm transition">Tolak / Perbaiki Lagi</button>
              </div>
            </div>`);

    el.innerHTML = `
      <div class="flex items-center gap-2 mb-4 flex-wrap">
        <button onclick="SiUI.closeChat()" class="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:bg-indigo-50 rounded-lg px-2.5 py-1.5 transition">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg>
          Kembali
        </button>
        <div class="min-w-0 flex-1">
          <h2 class="text-lg font-bold text-gray-900 truncate">${A.esc(ctx.subjek)}</h2>
          <div class="flex flex-wrap items-center gap-2 mt-0.5"><span id="chatBadgeTop">${A.badge(ctx.status)}</span><span class="text-xs text-gray-500">Dengan ${A.esc(ctx.opponentName)}</span></div>
        </div>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-[340px,1fr] gap-4 items-start">
        <div class="order-2 lg:order-1 space-y-3">${left}</div>
        <div class="order-1 lg:order-2 bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col lg:h-[calc(100vh-170px)]">
          <div id="newMsgPill" class="shrink-0 px-4 pt-2 hidden">
            <span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-violet-700 bg-violet-50 rounded-full px-3 py-1">
              <span class="w-1.5 h-1.5 rounded-full bg-violet-600 animate-pulse"></span> Pesan baru
            </span>
          </div>
          <div id="chatThread" class="flex-1 overflow-y-auto p-4 space-y-3 min-h-[300px]">${threadHtml}</div>
          <div class="shrink-0 border-t border-gray-100 p-3">${composer}</div>
        </div>
      </div>`;

    const threadBox = el.querySelector('#chatThread');
    if (threadBox) threadBox.scrollTop = threadBox.scrollHeight;

    const newMsgPill = el.querySelector('#newMsgPill');
    const showNewMsg = () => {
      if (!newMsgPill) return;
      newMsgPill.classList.remove('hidden');
      clearTimeout(newMsgPill._t);
      newMsgPill._t = setTimeout(() => newMsgPill.classList.add('hidden'), 5000);
    };

    const composerForm = el.querySelector('#chatComposer');
    if (composerForm && composerForm.content) {
      composerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = composerForm.querySelector('button[type=submit]');
        const content = (composerForm.content.value || '').trim();
        if (isStudent) {
          if (btn) { btn.disabled = true; }
          const file = composerForm.file && composerForm.file.files ? composerForm.file.files[0] : null;
          try {
            await opts.sendRevisi({ content: content || 'Revisi diunggah.', file });
            if (opts.reload) await opts.reload();
          } catch (err) { U.toast(err.message, 'error'); if (btn) btn.disabled = false; }
        } else {
          if (!content) return;
          if (btn) { btn.disabled = true; }
          try {
            await opts.sendKomentar(content);
            if (opts.reload) await opts.reload();
          } catch (err) { U.toast(err.message, 'error'); if (btn) btn.disabled = false; }
        }
      });
    }
    const dz = el.querySelector('#chatDropzone');
    if (dz) {
      const fileInput = el.querySelector('input[name=file]');
      const dzText = el.querySelector('#chatDropzoneText');
      const setFile = (f) => {
        const dt = new DataTransfer();
        dt.items.add(f);
        fileInput.files = dt.files;
        dzText.innerHTML = `<span class="text-indigo-600 font-semibold">${A.esc(f.name)}</span> <span class="text-gray-400">(${(f.size / 1024).toFixed(0)} KB)</span>`;
        dz.classList.remove('border-indigo-500', 'bg-indigo-100', 'border-red-400', 'bg-red-50');
      };
      const announce = (ok, msg) => {
        dzText.innerHTML = ok
          ? `<span class="text-red-500 font-semibold">${A.esc(msg)}</span>`
          : `<span class="text-indigo-600 font-semibold">${A.esc(msg)}</span>`;
      };
      dz.addEventListener('click', () => fileInput.click());
      dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('border-indigo-500', 'bg-indigo-100'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('border-indigo-500', 'bg-indigo-100'));
      dz.addEventListener('drop', (e) => {
        e.preventDefault();
        dz.classList.remove('border-indigo-500', 'bg-indigo-100');
        const f = e.dataTransfer.files && e.dataTransfer.files[0];
        if (!f) return;
        const ok = /\.(docx|pdf)$/i.test(f.name) && f.size <= 25 * 1024 * 1024;
        if (!ok) { announce(false, 'Hanya .docx atau .pdf, maks 25 MB'); return; }
        setFile(f);
      });
      fileInput.addEventListener('change', () => { if (fileInput.files[0]) setFile(fileInput.files[0]); });
    }
    const bv = el.querySelector('#btnValidasi');
    if (bv) bv.onclick = async () => { bv.disabled = true; try { await opts.validasi(); } catch (err) { U.toast(err.message, 'error'); bv.disabled = false; } };
    const bt = el.querySelector('#btnTolak');
    if (bt) bt.onclick = async () => { bt.disabled = true; try { await opts.tolak(); } catch (err) { U.toast(err.message, 'error'); bt.disabled = false; } };

    // Polling real-time: sinkronkan percakapan tanpa mengganggu saat mengetik
    if (opts.poll) {
      const alive = () => document.body.contains(el) && !!el.querySelector('#chatThread');
      const composing = () => {
        const t = el.querySelector('#chatComposer textarea[name=content]');
        const f = el.querySelector('#chatComposer input[name=file]');
        return !!(t && (t.value.trim() || (f && f.files && f.files.length)));
      };
      startPoll({
        el,
        busy: false,
        alive,
        fn: async () => {
          if (!alive()) { releasePoll(el); return; }
          if (document.hidden || composing() || pollRegs.get(el)?.busy) return;
          const reg = pollRegs.get(el);
          if (reg) reg.busy = true;
          try {
            const changed = await opts.poll();
            if (changed) showNewMsg();
          } catch (e) { /* senyap */ }
          if (reg) reg.busy = false;
        },
      });
    }
  }

  // ---------- Real-time sync ----------
  const pollRegs = new Map(); // el -> { el, h, fn, alive, busy }
  function releasePoll(el) {
    const reg = pollRegs.get(el);
    if (reg) { if (reg.h) clearInterval(reg.h); pollRegs.delete(el); }
  }
  function startPoll(reg) {
    releasePoll(reg.el);
    pollRegs.set(reg.el, reg);
    reg.h = setInterval(reg.fn, 8000);
  }
  function pollVisible() {
    if (document.hidden) return;
    for (const reg of pollRegs.values()) {
      if (reg.alive && reg.alive()) reg.fn();
    }
  }
  window.addEventListener('focus', pollVisible);
  document.addEventListener('visibilitychange', pollVisible);

  // Badge jumlah pesan belum dibaca
  function unreadPill(n) {
    return n > 0
      ? `<span class="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-orange-500 text-white text-[10px] font-bold" title="Pesan belum dibaca">${n}</span>`
      : '';
  }

  // ---------- Pagination (client-side) ----------
  const PAGERS = new Map();
  function registerPager(id, apply) { PAGERS.set(id, apply); }
  function paginate(id, page) { const fn = PAGERS.get(id); if (fn) fn(page); }
  function pagerBar(id, page, total, perPage) {
    const pages = Math.max(1, Math.ceil(total / perPage));
    if (pages <= 1) return '';
    const btn = (n, label, isActive, disabled) => {
      const cls = isActive
        ? 'bg-indigo-600 text-white border-indigo-600'
        : disabled ? 'text-gray-300 cursor-default'
        : 'bg-white text-gray-600 hover:bg-gray-100';
      const attr = disabled ? 'disabled' : `onclick="SiUI.paginate('${id}', ${n})"`;
      return `<button ${attr} class="min-w-8 h-8 px-2 rounded-lg text-sm font-semibold border border-gray-200 ${cls}">${label}</button>`;
    };
    const start = Math.max(1, Math.min(page - 2, pages - 4));
    const end = Math.min(pages, start + 4);
    const nums = [];
    for (let i = start; i <= end; i++) nums.push(i);
    return `<div class="flex items-center justify-center gap-1.5 mt-5 flex-wrap">
      ${btn(page - 1, '‹', false, page === 1)}
      ${nums.map((n) => btn(n, n, n === page, false)).join('')}
      ${btn(page + 1, '›', false, page === pages)}
      <span class="text-xs text-gray-400 ml-2">${total} data</span>
    </div>`;
  }

  global.SiUI = { toast, confirmDialog, openModal, renderReport, spinner, openGantiPassword, startSse, stopSse, isTyping, shell, navigate, logout, toggleMobile, emptyState, searchSelect, chatLayoutInto, chatThreadHtml, startPoll, releasePoll, unreadPill, registerPager, paginate, pagerBar };
})(window);