const fs = require('fs');
const path = require('path');
const mammoth = require('mammoth');
const pdfParse = require('pdf-parse/lib/pdf-parse.js');
const JSZip = require('jszip');

async function extractDocx(filePath) {
  const buffer = await fs.promises.readFile(filePath);
  const result = await mammoth.extractRawText({ buffer });
  const meta = await extractDocxMeta(buffer);
  return { text: result.value.trim(), meta };
}

async function extractDocxMeta(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  let documentXml = '';
  try {
    documentXml = await zip.file('word/document.xml').async('string');
  } catch {
    return {};
  }

  const meta = { fromDocx: true };

  // Margin (pgMar dalam 20-an poin, dalam satuan twips -> 1/20 pt)
  const m = documentXml.match(/<w:pgMar\b([^>]*)\/>/);
  if (m) {
    const top = /w:top="(\d+)"/.exec(m[1]);
    const bottom = /w:bottom="(\d+)"/.exec(m[1]);
    const left = /w:left="(\d+)"/.exec(m[1]);
    const right = /w:right="(\d+)"/.exec(m[1]);
    meta.margin = {
      top_cm: top ? Math.round((+top[1] / 20 / 28.35) * 100) / 100 : null,
      bottom_cm: bottom ? Math.round((+bottom[1] / 20 / 28.35) * 100) / 100 : null,
      left_cm: left ? Math.round((+left[1] / 20 / 28.35) * 100) / 100 : null,
      right_cm: right ? Math.round((+right[1] / 20 / 28.35) * 100) / 100 : null,
    };
  } else {
    meta.margin = null;
  }

  // Line spacing (w:line dalam 240-an pt, 360 = 1.5, 480 = double)
  const spacing = [];
  for (const sm of documentXml.matchAll(/<w:spacing\b[^>]*w:line="(\d+)"[^>]*\/?>/g)) {
    spacing.push(+sm[1]);
  }
  meta.lineSpacing = spacing.length ? { configs: spacing, lines: [...new Set(spacing)] } : null;

  // Font
  const fonts = new Set();
  for (const fm of documentXml.matchAll(/w:ascii="([^"]+)"/g)) fonts.add(fm[1]);
  meta.fonts = [...fonts];

  // Pemisah halaman (page break) antar bab
  const explicitBreaks = (documentXml.match(/<w:br\s[^>]*w:type="page"/g) || []).length;
  const beforeBreaks = (documentXml.match(/<w:pageBreakBefore\s*\/?>/g) || []).length;
  meta.pageBreaks = explicitBreaks + beforeBreaks;

  return meta;
}

async function extractPdf(filePath) {
  const buffer = await fs.promises.readFile(filePath);
  const result = await pdfParse(buffer);
  return { text: result.text.trim(), meta: { fromDocx: false, pages: result.numpages, info: result.info } };
}

async function extractText(filePath, formatHint) {
  let ext = (formatHint || path.extname(filePath)).toLowerCase();
  if (ext && !ext.startsWith('.')) ext = '.' + ext;
  try {
    if (ext === '.docx') return await extractDocx(filePath);
    if (ext === '.pdf') return await extractPdf(filePath);
    throw new Error(`Format ${ext} tidak didukung. Gunakan .docx atau .pdf`);
  } catch (e) {
    if (e.code === 'ERR_FILE_NOT_FOUND' || e.code === 'ENOENT') {
      throw new Error('Berkas tidak ditemukan di server');
    }
    throw e;
  }
}

module.exports = { extractText, extractDocx, extractPdf };