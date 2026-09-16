// Analisis naskah skripsi: offline (rule-based) + integrasi LanguageTool/OpenAI.
// Output berupa laporan checklist yang ringkas & actionable.

const { typos } = require('./dictionaries');

// ---------- Utility ----------
function countWords(text) {
  return (text.match(/\b[\w\u00C0-\u024F']+\b/g) || []).length;
}

function findLines(text, pattern) {
  const lines = [];
  text.split('\n').forEach((line, i) => {
    if (new RegExp(pattern, 'i').test(line)) lines.push({ line: line.trim().slice(0, 120), lineNumber: i + 1 });
  });
  return lines;
}

// Ekstrak isi satu bagian (antar heading) dari baris teks
function grabSection(text, headingRe, stopRe) {
  const lines = text.split('\n');
  let start = -1;
  for (let i = 0; i < lines.length; i++) if (headingRe.test(lines[i].trim())) { start = i + 1; break; }
  if (start === -1) return '';
  const out = [];
  for (let i = start; i < lines.length; i++) {
    const t = lines[i].trim();
    if (stopRe.test(t)) break;
    out.push(lines[i]);
  }
  return out.join('\n').trim();
}

// Ekstrak JSON dari respons LLM secara robust (tahan fence markdown / teks ekstra)
function extractJson(content) {
  let s = String(content || '').trim();
  const fence = s.match(/```(?:json)?\s*\n?([\s\S]*?)```/);
  if (fence) s = fence[1].trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start !== -1 && end > start) s = s.slice(start, end + 1);
  return JSON.parse(s);
}

// ---------- Kategori: Ejaan & Tata Bahasa ----------
function checkGrammar(text, meta) {
  const issues = [];
  let passed = 0;
  const checks = [];

  // 1. Makna: tidak boleh ada double space lebih dari 1
  const doubleSpace = (text.match(/ {2,}/g) || []).length;
  if (doubleSpace > 3) {
    issues.push({ severity: 'sedang', type: 'spasi', message: `Terdapat ${doubleSpace} kemunculan spasi ganda di dalam naskah.`, suggestion: 'Ganti spasi ganda menjadi satu spasi tunggal.' });
  } else passed++;

  // 2. Spasi sebelum tanda baca
  const spaceBeforePunct = (text.match(/\s+[.,;:!?]/g) || []).length;
  if (spaceBeforePunct > 0) {
    issues.push({ severity: 'rendah', type: 'spasi', message: `${spaceBeforePunct} tanda baca didahului spasi (contoh: "teknologi .").`, suggestion: 'Hapus spasi sebelum tanda baca (tulis "teknologi.").' });
  } else passed++;

  // 3. Tanpa spasi setelah tanda baca
  const noSpaceAfter = (text.match(/[.,;:!?]\w/g) || []).length;
  if (noSpaceAfter > 0) {
    issues.push({ severity: 'sedang', type: 'spasi', message: `${noSpaceAfter} tanda baca tanpa spasi setelahnya (contoh: "cepat,tepat").`, suggestion: 'Berikan spasi setelah tanda baca (tulis "cepat, tepat").' });
  } else passed++;

  // 4. Kata berulang
  const repeated = (text.match(/\b(\w{3,})\s+\1\b/g) || []).filter((w) => !['yang', 'dan', 'di', 'ke', 'ini', 'itu', 'ada', 'saja', 'hanya', 'dengan', 'akan', 'juga', 'bisa', 'harus', 'dari', 'pada', 'atau', 'untuk', 'agar', 'saat', 'perlu', 'tidak', 'sangat', 'lebih', 'lalu', 'sudah', 'belum', 'para', 'oleh'].includes(w.split(' ')[0].toLowerCase()));
  if (repeated.length > 0) {
    issues.push({ severity: 'sedang', type: 'penulisan', message: `Terdapat kata ganda: ${repeated.slice(0, 5).join(', ')}${repeated.length > 5 ? ' dll.' : '.'}`, suggestion: 'Hapus salah satu kata yang terulang.' });
  } else passed++;

  // 5. Kamus ejaan tidak baku
  const dict = new Map(typos.filter((t) => !String(t.fix).includes('(benar)') && t.word !== t.fix).map((t) => [t.word.toLowerCase(), t.fix]));
  const wrongMap = new Map();
  const tokenRe = /[a-z][a-z\u00C0-\u024F']*(-[a-z\u00C0-\u024F']+)*/g;
  let tm;
  while ((tm = tokenRe.exec(text)) !== null) {
    const word = tm[0];
    if (dict.has(word)) {
      const fix = dict.get(word);
      wrongMap.set(word, { count: (wrongMap.get(word)?.count || 0) + 1, fix });
    }
  }
  if (wrongMap.size > 0) {
    const sample = [...wrongMap.entries()].slice(0, 8).map(([w, v]) => `"${w}" → "${v.fix}" (${v.count}x)`).join(', ');
    issues.push({ severity: 'sedang', type: 'ejaan', message: `Ditemukan ${wrongMap.size} bentuk kata tidak baku: ${sample}${wrongMap.size > 8 ? ', dll.' : '.'}`, suggestion: 'Ganti dengan kata baku sesuai KBBI/Kamus Besar Bahasa Indonesia.' });
  } else passed++;

  // 6. Kalimat diawali huruf kecil setelah tanda titik
  const lowerStart = [];
  const re = /(?:^|[.!?]\s+)(?:[a-z])/g;
  let mm;
  while ((mm = re.exec(text))) {
    const c = mm[0].match(/[a-z]/);
    if (c) lowerStart.push(mm.index + mm[0].indexOf(c[0]));
  }
  // filter false positives: "v2", "e-commerce", awalan "di"? -> hentikan: hanya jika kata biasa
  const lowerStartFiltered = lowerStart.filter((idx) => /[a-z]/.test(text[idx]) && !/[0-9&]/.test(text[idx - 1] || ''));
  if (lowerStartFiltered.length > 3) {
    issues.push({ severity: 'sedang', type: 'tata-bahasa', message: `${lowerStartFiltered.length} kalimat dimulai dengan huruf kecil setelah tanda titik.`, suggestion: 'Awali setiap kalimat dengan huruf kapital.' });
  } else passed++;

  // 7. "di" dan "ke" sebagai kata depan vs awalan (heuristic umum)
  const diKataDepan = (text.match(/\bdi\s+(?!(atas|mana|mana|sini|situ|sana|samping|bawah|sebelah|belakang|depan|antara|dalam|luar|seberang))\w{3,}\b/g) || []).length;
  if (diKataDepan > 2) {
    issues.push({ severity: 'sedang', type: 'tata-bahasa', message: `Kemungkinan ${diKataDepan} frasa "di + kata kerja" yang seharusnya berupa awalan (misal: "di lakukan" → "dilakukan").`, suggestion: 'Gunakan awalan "di-" untuk kata kerja (dilakukan, dikembangkan), dan kata depan "di" untuk tempat (di sekolah, di Indonesia).' });
  } else passed++;

  return finalizeCategory({ name: 'Ejaan & Tata Bahasa', key: 'grammar', issues, passed, checks });
}

// ---------- Kategori: Struktur Bab ----------
function checkStructure(text) {
  const issues = [];
  const checks = [];
  let passed = 0;

  const babRe = /^BAB\s+([IVXLC]+|[0-9]+)\s*$/gmi;
  const babMatches = [...text.matchAll(babRe)];
  const babTitles = ['PENDAHULUAN', 'KAJIAN PUSTAKA', 'TINJAUAN PUSTAKA', 'LANDASAN TEORI', 'STUDI LITERATUR', 'METODOLOGI', 'METODE PENELITIAN', 'METODOLOGI PENELITIAN', 'HASIL', 'HASIL DAN PEMBAHASAN', 'KESIMPULAN', 'PENUTUP', 'KESIMPULAN DAN SARAN'];

  if (babMatches.length === 0) {
    issues.push({ severity: 'tinggi', type: 'struktur', message: 'Tidak ditemukan penanda "BAB" pada naskah.', suggestion: 'Tambahkan penanda dan judul bab (BAB I … BAB V) sesuai pedoman penulisan.' });
  } else {
    const babWords = babMatches.map((m, i) => {
      const start = m.index;
      const end = i + 1 < babMatches.length ? babMatches[i + 1].index : text.length;
      return { label: m[0] + ' ' + (text.slice(start + m[0].length, start + m[0].length + 40).split('\n')[0] || '').slice(0, 30), words: countWords(text.slice(start, end)) };
    });
    checks.push({ item: 'Naskah memiliki penanda BAB', ok: true });
    passed++;

    // minimal 5 bab?
    if (babMatches.length < 3) {
      issues.push({ severity: 'tinggi', type: 'struktur', message: `Hanya ditemukan ${babMatches.length} bab utama, umumnya skripsi membutuhkan minimal 3–5 bab.`, suggestion: 'Lengkapi struktur bab sesuai pedoman.' });
    } else passed++;

    // bab dengan isi terlalu pendek
    const emptyBabs = babWords.filter((b) => b.words < 100);
    if (emptyBabs.length > 0) {
      issues.push({ severity: 'sedang', type: 'struktur', message: `Bab berikut masih terlalu pendek (<100 kata): ${emptyBabs.map((b) => b.label.trim()).join(', ')}.`, suggestion: 'Kembangkan pembahasan di bab tersebut.' });
    } else passed++;
  }

  // Urutan bab (cari BAB I..V secara berurutan dalam teks)
  const order = ['I', 'II', 'III', 'IV', 'V'].map((n) => new RegExp(`^BAB\\s+${n}\\s*$`, 'mi'));
  let sequential = true;
  let lastIdx = -1;
  for (const re of order) {
    const m = text.match(re);
    if (m) {
      if (m.index < lastIdx) { sequential = false; break; }
      lastIdx = m.index;
    }
  }
  if (!sequential) issues.push({ severity: 'tinggi', type: 'struktur', message: 'Urutan penomoran bab tidak berurutan (BAB I → II → III → IV → V).', suggestion: 'Susun ulang bab sesuai urutan pedoman penulisan.' });
  else if (babMatches.length) passed++;

  // Bagian pendukung
  const hasAbstract = /\b(ABSTRAK|ABSTRACT|INTISARI)\b/i.test(text);
  if (!hasAbstract) issues.push({ severity: 'sedang', type: 'struktur', message: 'Bagian Abstrak/Intisari tidak ditemukan.', suggestion: 'Tambahkan halaman abstrak di awal naskah.' });
  else passed++;

  // ---------- Bagian pendukung (front matter) ----------
  const stopRe = /^(BAB\s+[IVXLC0-9]+|LAMPIRAN|DAFTAR\s+PUSTAKA|KATA\s+PENGANTAR)\b/i;
  const tocHeadRe = /^DAFTAR\s+(ISI|TABEL|GAMBAR|LAMPIRAN)\s*$/i;
  const hasToc = /\bDAFTAR\s+(ISI|TABEL|GAMBAR|LAMPIRAN)\b/i.test(text);

  // 1. Daftar Isi
  const tocStopRe = /^(KATA\s+PENGANTAR|DAFTAR\s+(TABEL|GAMBAR|LAMPIRAN|PUSTAKA)|ABSTRAK|INTISARI|LAMPIRAN|BAB\s+[IVXLC0-9]+\s*$)/i;
  const tocIsi = grabSection(text, /^DAFTAR\s+ISI\s*$/i, tocStopRe);
  if (tocIsi && /(^|\n)\s*BAB\s+[IVXLC0-9]+\b/i.test(tocIsi)) {
    checks.push({ item: 'Daftar Isi tersedia', ok: true });
    passed++;
    const tocHasBabs = /(^|\n)\s*BAB\s+[IVXLC0-9]+\b/i.test(tocIsi);
    const tocHasSub = /(^|\n)\s*\d+\.\d+(\.\d+)?\s+/i.test(tocIsi);
    const tocHasPage = /(^|\n)\s*\d{1,3}\s*$/m.test(tocIsi) || /\.{2,}.*\d{1,3}\s*$/m.test(tocIsi);
    if (!tocHasBabs && !tocHasSub) {
      issues.push({ severity: 'sedang', type: 'struktur', message: 'Daftar Isi terdeteksi tetapi tidak memuat entri bab/sub-bab (hanya menyebutkan judul tanpa rincian).', suggestion: 'Susun daftar isi otomatis yang mencantumkan seluruh bab dan sub-bab beserta nomor halaman.' });
    } else {
      checks.push({ item: 'Daftar Isi memuat entri bab/sub-bab', ok: true });
      passed++;
      if (!tocHasPage) {
        issues.push({ severity: 'sedang', type: 'struktur', message: 'Daftar Isi tampaknya tidak menyertakan nomor halaman untuk setiap entri.', suggestion: 'Pastikan tiap entri daftar isi memiliki nomor halaman (dot leader).' });
      } else {
        checks.push({ item: 'Daftar Isi memuat nomor halaman', ok: true });
        passed++;
      }
    }
  } else {
    issues.push({ severity: 'sedang', type: 'struktur', message: 'Bagian DAFTAR ISI tidak ditemukan.', suggestion: 'Tambahkan halaman daftar isi di awal naskah.' });
  }

  // 2. Kata Pengantar
  const kataPengantar = grabSection(text, /^KATA\s+PENGANTAR\s*$/i, stopRe);
  if (kataPengantar) {
    checks.push({ item: 'Kata Pengantar tersedia', ok: true });
    passed++;
    if (countWords(kataPengantar) < 50) {
      issues.push({ severity: 'rendah', type: 'struktur', message: 'Kata Pengantar terkesan terlalu singkat (<50 kata).', suggestion: 'Perpanjang kata pengantar: ucapan syukur, maksud penulisan, dan harapan penulis.' });
    } else {
      checks.push({ item: 'Kata Pengantar memadai', ok: true });
      passed++;
    }
  } else {
    issues.push({ severity: 'sedang', type: 'struktur', message: 'Bagian KATA PENGANTAR tidak ditemukan.', suggestion: 'Tambahkan halaman kata pengantar setelah daftar isi.' });
  }

  // 3. Daftar Tabel / Gambar / Lampiran (wajib bila ada elemen terkait di naskah)
  const tableOccurrences = (text.match(/\bTabel\s+\d+(\.\d+)?\b/gi) || []).length;
  const figureOccurrences = (text.match(/\bGambar\s+\d+(\.\d+)?\b/gi) || []).length;
  const lampiranOccurrences = (text.match(/\bLampiran\b/gi) || []).length;

  const req = [
    { name: 'Daftar Tabel', head: /^DAFTAR\s+TABEL\s*$/i, present: /\bDAFTAR\s+TABEL\b/i.test(text), elems: tableOccurrences },
    { name: 'Daftar Gambar', head: /^DAFTAR\s+GAMBAR\s*$/i, present: /\bDAFTAR\s+GAMBAR\b/i.test(text), elems: figureOccurrences },
    { name: 'Daftar Lampiran', head: /^DAFTAR\s+LAMPIRAN\s*$/i, present: /\bDAFTAR\s+LAMPIRAN\b/i.test(text), elems: lampiranOccurrences },
  ];
  for (const r of req) {
    if (r.present) {
      checks.push({ item: `${r.name} tersedia`, ok: true });
      passed++;
    } else if (r.elems > 0) {
      issues.push({ severity: 'sedang', type: 'struktur', message: `${r.name} tidak ditemukan, padahal naskah memuat ${r.elems} ${r.name === 'Daftar Lampiran' ? 'penyebutan Lampiran' : r.name === 'Daftar Tabel' ? 'tabel' : 'gambar'}.`, suggestion: `Tambahkan ${r.name.toLowerCase()} yang mencantumkan semua ${r.name === 'Daftar Lampiran' ? 'lampiran' : r.name === 'Daftar Tabel' ? 'tabel' : 'gambar'} beserta nomor halamannya.` });
    } else {
      checks.push({ item: `${r.name} tidak wajib (tidak ada ${r.name === 'Daftar Lampiran' ? 'lampiran' : r.name === 'Daftar Tabel' ? 'tabel' : 'gambar'} terdeteksi)`, ok: true });
      passed++;
    }
  }

  const hasBiblio = /\bDAFTAR\s+PUSTAKA\b/i.test(text);
  if (!hasBiblio) issues.push({ severity: 'tinggi', type: 'struktur', message: 'Bagian DAFTAR PUSTAKA tidak ditemukan.', suggestion: 'Tambahkan daftar pustaka di akhir naskah.' });
  else passed++;

  // Sub-bab bernomor (1.1, 1.2)
  const numbered = (text.match(/^\s*\d\.\d+\s/gm) || []);
  if (numbered.length === 0) issues.push({ severity: 'sedang', type: 'struktur', message: 'Sub-bab bernomor (1.1, 1.2, dsb.) tidak ditemukan.', suggestion: 'Susun sub-bab dengan penomoran bertingkat (x.y).' });
  else passed++;

  return finalizeCategory({ name: 'Struktur Bab', key: 'structure', issues, passed, checks });
}

// ---------- Kategori: Format ----------
function checkFormat(text, meta) {
  const issues = [];
  const checks = [];
  let passed = 0;

  // Margin (pedoman Indonesia umum: atas 4, kiri 4, kanan 3, bawah 3) - dinilai informatif
  if (meta && meta.margin && meta.margin.top_cm) {
    const m = meta.margin;
    const okLoc = (label, v, target) => {
      const t = target === 4 ? [3.6, 4.4] : [2.6, 3.4];
      if (v < t[0] || v > t[1]) issues.push({ severity: 'sedang', type: 'format', message: `Margin ${label} ${v} cm tidak sesuai pedoman umum (±${target} cm).`, suggestion: `Atur margin ${label} = ${target} cm sesuai petunjuk penulisan.` });
      else { passed++; checks.push({ item: `Margin ${label} sesuai`, ok: true }); }
    };
    const targets = { top: 4, left: 4, right: 3, bottom: 3 };
    for (const [k, t] of Object.entries(targets)) if (m[k]) okLoc(k, m[k], t);
    if (!m.top_cm) issues.push({ severity: 'rendah', type: 'format', message: 'Pengaturan margin tidak lengkap pada metadata dokumen.', suggestion: 'Pastikan margin diatur 4-4-3-3 cm, lalu unggah ulang.' });
  } else if (meta && meta.fromDocx === true) {
    issues.push({ severity: 'rendah', type: 'format', message: 'Pengaturan margin tidak terdeteksi pada dokumen .docx (belum di-set atau menggunakan template kosong).', suggestion: 'Atur layout > marges ke 4-4-3-3 cm, simpan, lalu analisis ulang.' });
  } else {
    issues.push({ severity: 'rendah', type: 'format', message: 'Pengecekan margin hanya tersedia untuk berkas .docx (PDF disarankan untuk hasil akhir).', suggestion: 'Unggah .docx untuk pemeriksaan margin yang akurat.' });
  }

  // Spasi baris
  if (meta && meta.lineSpacing && meta.lineSpacing.lines.length) {
    const idealSpacing = [360, 480]; // 1.5 & 2.0
    const foundSpacing = meta.lineSpacing.lines;
    const ok = foundSpacing.some((s) => idealSpacing.includes(s));
    if (ok) { passed++; checks.push({ item: 'Spasi baris 1,5/2 (spasi ganda)', ok: true }); }
    else issues.push({ severity: 'sedang', type: 'format', message: 'Spasi baris dokumen tidak standar (umumnya 1,5 atau 2,0).', suggestion: 'Atur line spacing 1,5 atau 2,0 pada seluruh paragraf.' });
  } else if (meta && meta.fromDocx === true) {
    issues.push({ severity: 'sedang', type: 'format', message: 'Spasi baris pada dokumen .docx belum diatur secara eksplisit (kemungkinan jarak antar baris tidak konsisten).', suggestion: 'Atur line spacing 1,5 atau 2,0 pada seluruh paragraf (Paragraph > Line spacing).' });
  } else {
    issues.push({ severity: 'rendah', type: 'format', message: 'Pengaturan spasi baris tidak terdeteksi (berkas PDF).', suggestion: 'Unggah .docx agar spasi baris dapat dicek otomatis.' });
  }

  // Font
  if (meta && meta.fonts && meta.fonts.length) {
    const fonts = meta.fonts.map((f) => f.toLowerCase());
    if (fonts.some((f) => f.includes('times new roman'))) { passed++; checks.push({ item: 'Font utama Times New Roman', ok: true }); }
    else issues.push({ severity: 'sedang', type: 'format', message: `Font dokumen tidak menggunakan Times New Roman (terdeteksi: ${meta.fonts.join(', ')}).`, suggestion: 'Gunakan Times New Roman untuk seluruh naskah.' });
  }

  // Halaman baru antar bab
  if (meta && meta.pageBreaks > 1) { passed++; checks.push({ item: 'Terdapat pemisah halaman antar bab', ok: true }); }
  else if (meta && meta.pageBreaks !== undefined) {
    issues.push({ severity: 'rendah', type: 'format', message: 'Pemisah halaman (page break) antar bab tidak banyak terdeteksi.', suggestion: 'Mulai tiap bab pada halaman baru.' });
  }

  // Konsistensi penomoran sub-bab
  const numFmt = new Set();
  for (const t of text.matchAll(/^\s*(\d+\.\d+)(?:\.(\d+))?\s/gm)) numFmt.add(t[2] ? 'x.y.z' : 'x.y');
  if (numFmt.size > 1) issues.push({ severity: 'rendah', type: 'format', message: 'Penomoran sub-bab tidak konsisten dalam format kedalaman.', suggestion: 'Gunakan pola 1.1, 1.1.1, dst. secara konsisten.' });
  else passed++;

  // Tabel/gambar diberi keterangan?
  const hasTableCaption = /\bTabel\s+\d+\.\d+\b/i.test(text) || /\bGambar\s+\d+\.\d+\b/i.test(text);
  if (hasTableCaption) passed++;

  return finalizeCategory({ name: 'Format Penulisan', key: 'format', issues, passed, checks });
}

// ---------- Kategori: Sitasi & Daftar Pustaka ----------
function checkReferences(text) {
  const issues = [];
  const checks = [];
  let passed = 0;

  const inlineNumeric = (text.match(/\[[0-9]+\]/g) || []).map((m) => m.slice(1, -1));
  const inlineAuthor = (text.match(/\(([A-Z][A-Za-z]+,?\s+(?:et\s+al\.?|[A-Za-z&]+)?\s*,?\s*\d{4})\)/g) || []);
  const authorYear = (text.match(/[A-Z][a-z]+(\s+dan\s+[A-Z][a-z]+)?\s*\((\d{4})\)/g) || []);

  const totalCitations = inlineNumeric.length + inlineAuthor.length + authorYear.length;
  if (totalCitations === 0) {
    issues.push({ severity: 'tinggi', type: 'sitasi', message: 'Tidak ada sitasi yang terdeteksi di dalam naskah.', suggestion: 'Tambahkan sitasi (mis. [1] atau (Penulis, 2020)) pada tiap klaim/rujukan.' });
  } else {
    passed++;
    checks.push({ item: 'Sitasi di dalam naskah ada', ok: true });
  }

  // Daftar pustaka
  const bibLines = [];
  const lines = text.split('\n');
  let inBib = false;
  for (const line of lines) {
    if (/^DAFTAR\s+PUSTAKA\s*$/i.test(line.trim())) { inBib = true; continue; }
    if (inBib) {
      if (/^\s*([A-Z][A-Za-z'-]+,?.*\d{4}|\[\d+\]|(\d+)[\.\)])/.test(line.trim())) {
        bibLines.push(line.trim());
      } else if (line.trim() && /^[A-Z]/.test(line.trim())) {
        if (bibLines.length && line.trim().length > 15 && !/^BAB\s+/i.test(line.trim())) {
          // kemungkinan lanjutan entri (baris kontinuasi)
        }
      }
    }
  }

  if (bibLines.length === 0) {
    issues.push({ severity: 'tinggi', type: 'sitasi', message: 'Entri daftar pustaka tidak terdeteksi.', suggestion: 'Susun daftar pustaka sesuai gaya selingkung (umumnya APA/Harvard) di akhir naskah.' });
  } else {
    passed++;
    checks.push({ item: `Daftar pustaka memuat ${bibLines.length} entri`, ok: true });
  }

  // Konsistensi antar sitasi & daftar pustaka (numbered style)
  let mismatch = 0;
  if (inlineNumeric.length > 0 && bibLines.length > 0) {
    const bibNums = new Set(bibLines.map((l) => (/^\[\s*(\d+)\s*\]/.exec(l) || /^(\d+)[\.\)]/.exec(l))?.[1]).filter(Boolean));
    for (const c of inlineNumeric) if (!bibNums.has(c)) mismatch++;
    if (mismatch > 0) {
      issues.push({ severity: 'sedang', type: 'sitasi', message: `${mismatch} sitasi bernomor tidak memiliki entri yang cocok di daftar pustaka.`, suggestion: 'Pastikan setiap sitasi [n] tersedia di daftar pustaka dengan nomor yang sama.' });
    } else passed++;
  } else if (inlineAuthor.length > 0 || authorYear.length > 0) {
    passed++;
  }

  // Rata-rata tahun ≤5 tahun terakhir (informative)
  const years = [...text.matchAll(/\b(19|20)\d{2}\b/g)].map((m) => +m[0]);
  if (years.length > 0) {
    const currentYear = new Date().getFullYear();
    const recent = years.filter((y) => currentYear - y <= 5).length;
    const pct = Math.round((recent / years.length) * 100);
    if (pct < 50) {
      issues.push({ severity: 'rendah', type: 'sitasi', message: `Hanya ${pct}% referensi yang berusia ≤5 tahun (umumnya disarankan ≥50%).`, suggestion: 'Tambah referensi terbaru untuk memperkuat kebaruan.' });
    } else passed++;
  }

  // Format URL/DOI
  const doi = (text.match(/doi\.org/g) || []).length;
  if (doi) passed++;

  return finalizeCategory({ name: 'Sitasi & Daftar Pustaka', key: 'references', issues, passed, checks });
}

function finalizeCategory({ name, key, issues, passed, checks, extraChecks = 0 }) {
  const possible = Math.max(passed + issues.length + extraChecks, 1);
  const score = Math.max(0, Math.min(100, Math.round((passed / possible) * 100)));
  return { key, name, issues, passed, checks, score, possible };
}

// ---------- LanguageTool ----------
async function checkWithLanguageTool(text, config) {
  const url = (config.languagetoolApiUrl || 'https://api.languagetool.org/v2/check').trim();
  const key = config.languagetoolApiKey || '';
  try {
    const body = new URLSearchParams();
    body.set('text', text.slice(0, 150000));
    body.set('language', 'id-ID');
    if (key) body.set('apiKey', key);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    const resp = await fetch(url, {
      method: 'POST',
      body,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) return [];
    const data = await resp.json();
    return (data.matches || []).slice(0, 40).map((m) => ({
      severity: m.rule && m.rule.issueType === 'misspelling' ? 'tinggi' : (m.rule && m.rule.issueType === 'grammar' ? 'sedang' : 'rendah'),
      type: 'languagetool',
      message: (m.message || '').replace(/<[^>]+>/g, '').replace(/\.$/, '') + '.',
      suggestion: (m.replacements || []).slice(0, 2).map((r) => r.value).join(', ') || 'Periksa kembali kalimat tersebut.',
      context: (m.context && m.context.text) ? m.context.text.slice(Math.max(0, m.context.offset), Math.max(0, m.context.offset + m.context.length)) + '…' : '',
    }));
  } catch {
    return []; // gagal / offline -> diam-diam fallback
  }
}

// ---------- OpenAI / OpenAI-compatible (opsional) ----------
// Bisa dipakai untuk OpenAI, DeepSeek (https://api.deepseek.com), Groq (https://api.groq.com/openai/v1),
// Mistral, OpenRouter, dll — semuanya berbasis API "chat/completions" yang sama.
async function enhanceWithOpenAI(text, config, offlineReport) {
  if (!config.openaiEnabled || !config.openaiApiKey) return null;
  const model = config.openaiModel || 'gpt-4o-mini';
  const baseUrl = (config.openaiBaseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
  const isOfficialOpenAI = baseUrl === 'https://api.openai.com/v1';
  const maxWords = text.split(/\s+/).length;
  const excerpt = maxWords > 12000 ? text.split(/\s+/).slice(0, 12000).join(' ') : text;
  const prompt = `Kamu adalah asisten penelaah naskah skripsi. Analisis naskah berikut dan berikan laporan checklis.

PEDOMAN OUTPUT: KELUARKAN HANYA JSON dengan struktur:
{
  "overall": 0-100,
  "summary": "ringkasan satu-dua kalimat",
  "suggestions": [{"severity":"tinggi|sedang|rendah","type":"ejaan|struktur|format|sitasi","message":"...","suggestion":"...", "location":"..."}]
}

NASKAH:
---
${excerpt.slice(0, 60000)}
---`;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.openaiApiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        ...(isOfficialOpenAI ? { response_format: { type: 'json_object' } } : {}),
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) {
      const bodyMsg = await resp.text();
      throw new Error(`OpenAI HTTP ${resp.status}: ${bodyMsg.slice(0, 200)}`);
    }
    const data = await resp.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error('OpenAI tidak mengembalikan konten');
    return extractJson(content);
  } catch (e) {
    return { error: e.message };
  }
}

// ---------- Gemini (opsional) ----------
async function enhanceWithGemini(text, config) {
  if (!config.geminiEnabled || !config.geminiApiKey) return null;
  const model = config.geminiModel || 'gemini-flash-latest';
  const maxWords = countWords(text);
  const excerpt = maxWords > 12000 ? text.split(/\s+/).slice(0, 12000).join(' ') : text;
  const prompt = `Kamu adalah asisten penelaah naskah skripsi berbahasa Indonesia. Analisis naskah berikut dan berikan laporan checklis.

PEDOMAN OUTPUT: KELUARKAN HANYA JSON dengan struktur:
{
  "overall": 0-100,
  "summary": "ringkasan satu-dua kalimat",
  "suggestions": [{"severity":"tinggi|sedang|rendah","type":"ejaan|struktur|format|sitasi","message":"...","suggestion":"...", "location":"..."}]
}

NASKAH:
---
${excerpt.slice(0, 60000)}
---`;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
      }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) {
      const bodyMsg = await resp.text();
      throw new Error(`Gemini HTTP ${resp.status}: ${bodyMsg.slice(0, 200)}`);
    }
    const data = await resp.json();
    const content = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('') || '';
    if (!content) throw new Error('Gemini tidak mengembalikan konten');
    return extractJson(content);
  } catch (e) {
    return { error: e.message };
  }
}

// ---------- Laporan utama ----------
async function analyzeDocument({ text, filename, meta, config }) {
  config = config || {};
  const truthy = (v) => v === true || v === '1' || v === 1;
  const cfg = {
    openaiEnabled: truthy(config.openaiEnabled),
    openaiApiKey: config.openaiApiKey || '',
    openaiModel: config.openaiModel || 'gpt-4o-mini',
    openaiBaseUrl: config.openaiBaseUrl || 'https://api.openai.com/v1',
    geminiEnabled: truthy(config.geminiEnabled),
    geminiApiKey: config.geminiApiKey || '',
    geminiModel: config.geminiModel || 'gemini-flash-latest',
    languagetoolEnabled: config.languagetoolEnabled !== false && config.languagetoolEnabled !== '0',
    languagetoolApiUrl: config.languagetoolApiUrl || 'https://api.languagetool.org/v2/check',
    languagetoolApiKey: config.languagetoolApiKey || '',
  };

  const offlineGrammar = checkGrammar(text, meta);
  const structure = checkStructure(text);
  const format = checkFormat(text, meta);
  const references = checkReferences(text);

  let grammar = offlineGrammar;
  let provider = 'offline';

  // Grammar via LanguageTool (bila diaktifkan)
  let ltIssues = [];
  if (cfg.languagetoolEnabled) {
    ltIssues = await checkWithLanguageTool(text, cfg);
    if (ltIssues.length) {
      provider = 'mixed';
      grammar = { ...grammar, issues: ltIssues.concat(grammar.issues), passed: grammar.passed, ltUsed: ltIssues.length };
    }
  }

  // OpenAI (opsional)
  let openaiData = null;
  if (cfg.openaiEnabled && cfg.openaiApiKey) {
    openaiData = await enhanceWithOpenAI(text, cfg, null);
    if (openaiData && !openaiData.error) provider = 'mixed';
  }

  // Gemini (opsional)
  let geminiData = null;
  if (cfg.geminiEnabled && cfg.geminiApiKey) {
    geminiData = await enhanceWithGemini(text, cfg);
    if (geminiData && !geminiData.error) provider = 'mixed';
  }

  const overall = Math.round((grammar.score + structure.score + format.score + references.score) / 4);

  const summary = openaiData?.summary || geminiData?.summary || buildSummary({
    grammarScore: grammar.score, structure, format, references, wordCount: countWords(text),
  });

  // Checklist datar (actionable)
  const checklist = [];
  for (const cat of [grammar, structure, format, references]) {
    for (const ch of cat.checks || []) checklist.push({ category: cat.key, item: ch.item, ok: true });
  }
  for (const cat of [grammar, structure, format, references]) {
    for (const issue of cat.issues) checklist.push({
      category: cat.key,
      item: issue.message,
      ok: false,
      note: issue.suggestion,
      severity: issue.severity,
    });
  }
  for (const s of openaiData?.suggestions || []) {
    checklist.push({ category: s.type, item: s.message, ok: false, note: s.suggestion, severity: s.severity });
  }
  for (const s of geminiData?.suggestions || []) {
    checklist.push({ category: s.type, item: s.message, ok: false, note: s.suggestion, severity: s.severity });
  }

  return {
    provider,
    aiUsed: {
      offline: true,
      languagetool: ltIssues.length > 0,
      openai: !!(openaiData && !openaiData.error),
      gemini: !!(geminiData && !geminiData.error),
      openaiError: openaiData?.error || null,
      geminiError: geminiData?.error || null,
    },
    filename,
    metadata: {
      words: countWords(text),
      chars: text.length,
      pages: meta && meta.pages ? meta.pages : (meta && meta.margin ? null : null),
      sections: findLines(text, '^BAB\\s+[IVXLC0-9]+').map((s) => s.line),
    },
    scores: { overall, grammar: grammar.score, structure: structure.score, format: format.score, references: references.score },
    summary,
    categories: { grammar, structure, format, references },
    checklist,
  };
}

function buildSummary({ grammarScore, structure, format, references, wordCount }) {
  const parts = [];
  if (grammarScore >= 85) parts.push('ejaan/tata bahasa sudah rapi');
  else parts.push('masih ada perbaikan ejaan/tata bahasa');
  if (structure.score >= 85) parts.push('struktur bab lengkap');
  else parts.push('perlu melengkapi/menyusun ulang struktur bab');
  if (references.score >= 85) parts.push('sitasi & daftar pustaka konsisten');
  else parts.push('sitasi/daftar pustaka perlu diselaraskan');
  const grade = overall => overall >= 85 ? 'Siap diajukan untuk bimbingan (dengan perbaikan minor).' : overall >= 65 ? 'Perlu diperbaiki sebelum bimbingan.' : 'Sebelum bimbingan, perbaiki terlebih dahulu berdasarkan temuan.';
  return `Naskah (±${wordCount} kata): ${parts.join('; ')}. ${grade(mathMean([grammarScore, structure.score, format.score, references.score]))}`;
}

function mathMean(arr) { return arr.reduce((a, b) => a + b, 0) / arr.length; }

module.exports = { analyzeDocument, checkGrammar, checkStructure, checkFormat, checkReferences };