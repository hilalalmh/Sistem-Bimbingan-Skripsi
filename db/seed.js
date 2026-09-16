const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');
const { getRow, getRows, runSql, initSchema } = require('../config/db');

function makeDocx(text, filename) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`);
  zip.folder('_rels').file('.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`);
  zip.folder('word').file('document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${text.split('\n').map((p) => (p.trim().startsWith('#') || p.trim().startsWith('BAB'))
      ? `<w:p><w:pPr><w:pStyle w:val="Heading1"/><w:spacing w:line="360" w:lineRule="auto"/><w:rPr><w:rFonts w:ascii="Times New Roman"/><w:sz w:val="24"/></w:rPr></w:pPr><w:r><w:t>${escapeXml(p)}</w:t></w:r></w:p>`
      : `<w:p><w:pPr><w:spacing w:line="360" w:lineRule="auto"/><w:rPr><w:rFonts w:ascii="Times New Roman"/><w:sz w:val="24"/></w:rPr></w:pPr><w:r><w:t>${escapeXml(p)}</w:t></w:r></w:p>`).join('\n    ')}
    <w:sectPr>
      <w:pgMar w:top="2268" w:bottom="1701" w:left="2268" w:right="1701" w:header="720" w:footer="720"/>
    </w:sectPr>
  </w:body>
</w:document>`);
  return zip.generateAsync({ type: 'nodebuffer' }).then((buf) => {
    const p = path.join(__dirname, '..', 'uploads', filename);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, buf);
    return { path: p, name: filename };
  });
}

function escapeXml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const SEED_DOCX_TEXT = `BAB I
PENDAHULUAN
1.1 Latar Belakang
Perkembangan teknology informasi saat ini sangat pesat sekali. Banyak pelakku bisnis yang beralih ke system digital. Hal ini menyebabkan dunia makin berubah. Penilitian ini bertujuan untk menganalisis dampak dari transformasi digital.
1.2 Rumusan Masalah
Bagamana penerapan teknologi dalam proses belajar mengajar?
1.3 Tujuan Penelitian
Untuk mengetahui dampak teknologi terhadap pendidikan.
BAB II
KAJIAN PUSTAKA
Penelitian ini mengacu pada beberapa teori terkait system informasi. Menurut [1] teknologi informasi membantu proses bisnis. Hal ini  juga selaras dengan pendapat [2] yang menekankan pentingnya inovasi.  Terdapat  kesenjangan  yang  signifikan  dalam  literatur.
BAB III
METODOLOGI PENELITIAN
Penelitian ini menggunakan metode kualitatif deskriptif. Data dikumpulkan melalui wawancara dan studi pustaka.
BAB IV
HASIL DAN PEMBAHASAN
Hasil penelitian menunjukan bahwa teknologi memberi dampak positif. Namun masih terdapat kendala, seperti kurangnya infrastruktur.
BAB V
KESIMPULAN
Kesimpulan dari penelitian ini adalah teknologi sangat membantu dunia pendidikan. Namun perlu dilakukan pemerataan akses.
DAFTAR PUSTAKA
[1] Setiawan, Budi. (2021). Teknologi Informasi dan Bisnis. Jakarta: Penerbit Andi.
[2] Sari, Dewi. (2020). Inovasi Digital. Bandung: Alfabeta.`;

async function seed() {
  await initSchema();

  const bcrypt = require('bcryptjs');
  const password = await bcrypt.hash('password123', 10);

  const cfgCnt = await getRow('SELECT COUNT(*) AS c FROM system_config');
  if (cfgCnt.c === 0) {
    const defaults = {
      'site_name': 'SiBing — Sistem Bimbingan Skripsi',
      'tahun_akademik': '2025/2026',
      'max_analysis_sec': '20',
      'openai_enabled': '0',
      'openai_api_key': '',
      'openai_model': 'gpt-4o-mini',
      'openai_base_url': 'https://api.openai.com/v1',
      'gemini_enabled': '0',
      'gemini_api_key': '',
      'gemini_model': 'gemini-flash-latest',
      'languagetool_enabled': '1',
      'languagetool_api_url': 'https://api.languagetool.org/v2/check',
      'languagetool_api_key': '',
    };
    for (const [k, v] of Object.entries(defaults)) {
      await runSql('INSERT IGNORE INTO system_config (`key`, value) VALUES (?, ?)', [k, v]);
    }
  }

  const topicCnt = await getRow('SELECT COUNT(*) AS c FROM topik');
  if (topicCnt.c === 0) {
    await runSql('INSERT IGNORE INTO topik (nama, prodi) VALUES (?, ?)', ['Sistem Informasi & E-Government', 'Sistem Informasi']);
    await runSql('INSERT IGNORE INTO topik (nama, prodi) VALUES (?, ?)', ['Kecerdasan Buatan & Machine Learning', 'Informatika']);
    await runSql('INSERT IGNORE INTO topik (nama, prodi) VALUES (?, ?)', ['Keamanan Siber', 'Informatika']);
    await runSql('INSERT IGNORE INTO topik (nama, prodi) VALUES (?, ?)', ['E-Commerce & UMKM Digital', 'Sistem Informasi']);
  }

  const tahunCnt = await getRow('SELECT COUNT(*) AS c FROM tahun_akademik');
  if (tahunCnt.c === 0) {
    await runSql('INSERT IGNORE INTO tahun_akademik (nama, aktif) VALUES (?, ?)', ['2024/2025', 0]);
    await runSql('INSERT IGNORE INTO tahun_akademik (nama, aktif) VALUES (?, ?)', ['2025/2026', 1]);
  }

  const userCnt = await getRow('SELECT COUNT(*) AS c FROM users');
  if (userCnt.c === 0) {
    const u1 = await runSql('INSERT INTO users (name, email, password, role, nim_nip, prodi) VALUES (?, ?, ?, ?, ?, ?)', ['Admin Sistem', 'admin@sibing.id', password, 'admin', 'ADM001', 'Sistem Informasi']);
    const d1 = await runSql('INSERT INTO users (name, email, password, role, nim_nip, prodi) VALUES (?, ?, ?, ?, ?, ?)', ['Dr. Ahmad Fauzi, M.Kom.', 'ahmad.fauzi@univ.ac.id', password, 'dosen', '197508152003121002', 'Sistem Informasi']);
    const d2 = await runSql('INSERT INTO users (name, email, password, role, nim_nip, prodi) VALUES (?, ?, ?, ?, ?, ?)', ['Dr. Siti Nurhaliza, M.T.', 'siti.nurhaliza@univ.ac.id', password, 'dosen', '198003202005012004', 'Informatika']);
    const m1 = await runSql('INSERT INTO users (name, email, password, role, nim_nip, prodi) VALUES (?, ?, ?, ?, ?, ?)', ['Andi Pratama', 'andi.pratama@univ.ac.id', password, 'mahasiswa', '2105001', 'Sistem Informasi']);
    const m2 = await runSql('INSERT INTO users (name, email, password, role, nim_nip, prodi) VALUES (?, ?, ?, ?, ?, ?)', ['Budi Santoso', 'budi.santoso@univ.ac.id', password, 'mahasiswa', '2105002', 'Sistem Informasi']);
    const m3 = await runSql('INSERT INTO users (name, email, password, role, nim_nip, prodi) VALUES (?, ?, ?, ?, ?, ?)', ['Citra Dewi', 'citra.dewi@univ.ac.id', password, 'mahasiswa', '2105003', 'Informatika']);

    const t1 = await getRow('SELECT id FROM topik WHERE nama = ?', ['Sistem Informasi & E-Government']);

    const s1 = await runSql('INSERT INTO skripsi (user_id, judul, topik_id, status) VALUES (?, ?, ?, ?)', [m1.insertId, 'Analisis Pengaruh Media Sosial terhadap Minat Belajar Mahasiswa Sistem Informasi', t1?.id ?? null, 'draft']);
    const s2 = await runSql('INSERT INTO skripsi (user_id, judul, topik_id, status) VALUES (?, ?, ?, ?)', [m2.insertId, 'Perancangan Sistem Informasi Akademik Berbasis Web pada Universitas Nusantara', t1?.id ?? null, 'draft']);
    const s3 = await runSql('INSERT INTO skripsi (user_id, judul, topik_id, status) VALUES (?, ?, ?, ?)', [m3.insertId, 'Implementasi Machine Learning untuk Prediksi Drop Out Mahasiswa', 2, 'draft']);

    await runSql('INSERT INTO pembimbing (skripsi_id, dosen_id, ke) VALUES (?, ?, ?)', [s1.insertId, d1.insertId, 1]);
    await runSql('INSERT INTO pembimbing (skripsi_id, dosen_id, ke) VALUES (?, ?, ?)', [s2.insertId, d1.insertId, 1]);
    await runSql('INSERT INTO pembimbing (skripsi_id, dosen_id, ke) VALUES (?, ?, ?)', [s3.insertId, d2.insertId, 1]);
  }

  // Data demo: dokumen sampel + analisis AI untuk skripsi budi (idempoten &
  // independen, sehingga bisa memperbaiki seed parsial yang gagal)
  const budiSkripsi = await getRow(`
    SELECT s.id, s.user_id FROM skripsi s JOIN users u ON u.id = s.user_id
    WHERE u.email = 'budi.santoso@univ.ac.id' ORDER BY s.id LIMIT 1
  `);
  if (budiSkripsi) {
    const sample = await makeDocx(SEED_DOCX_TEXT, 'naskah-budi-1.docx');
    let existingFile = await getRow('SELECT id, filename FROM files WHERE skripsi_id = ? LIMIT 1', [budiSkripsi.id]);
    if (existingFile && !fs.existsSync(path.join(__dirname, '..', 'uploads', existingFile.filename))) {
      await runSql('DELETE FROM files WHERE id = ?', [existingFile.id]);
      existingFile = null;
    }
    const fileId = existingFile
      ? existingFile.id
      : (await runSql('INSERT INTO files (skripsi_id, user_id, version, file_type, original_name, filename, mime, size) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [budiSkripsi.id, budiSkripsi.user_id, 1, 'naskah', sample.name, sample.name, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', fs.statSync(sample.path).size])).insertId;

    const analyseCnt = await getRow('SELECT COUNT(*) AS c FROM analyses WHERE skripsi_id = ?', [budiSkripsi.id]);
    if (analyseCnt.c === 0) {
      const { analyzeDocument } = require('../services/aiAnalyzer');
      const { extractText } = require('../services/documentParser');
      try {
        const { text } = await extractText(sample.path, 'docx');
        const report = await analyzeDocument({ text, filename: sample.name, config: { openaiEnabled: false, languagetoolEnabled: false } });
        await runSql('INSERT INTO analyses (file_id, skripsi_id, provider, status, overall, grammar, structure, format, `references`, summary, report_json, analyzed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())',
          [fileId, budiSkripsi.id, report.provider, 'selesai', report.scores.overall, report.scores.grammar, report.scores.structure, report.scores.format, report.scores.references, report.summary, JSON.stringify(report)]);
      } catch (e) {
        console.error('Seed analysis gagal:', e.message);
      }
    }
  }

  console.log('Database siap + data awal berhasil di-seed.');
  console.log('Akun demo (password: password123):');
  console.log('  admin  -> admin@sibing.id');
  console.log('  dosen  -> ahmad.fauzi@univ.ac.id / siti.nurhaliza@univ.ac.id');
  console.log('  mhs    -> andi.pratama@univ.ac.id / budi.santoso@univ.ac.id / citra.dewi@univ.ac.id');
}

if (require.main === module) {
  seed()
    .then(() => process.exit(0))
    .catch((e) => { console.error(e); process.exit(1); });
}

module.exports = { seed, SEED_DOCX_TEXT };