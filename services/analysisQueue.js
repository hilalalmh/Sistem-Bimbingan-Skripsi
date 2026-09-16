// Antrean analisis AI berjalan di belakang (async): request /analyze membalas 202
// dan pekerjaan dieksekusi secara sekuensial agar beban CPU/API eksternal stabil.
// Status 'processing' yang bersisa saat server mati akan direset ke 'gagal' di server.js.

const { getRow, getRows, runSql } = require('../config/db');
const { safeFilePath, validateFileContent } = require('../middleware/upload');
const { extractText } = require('./documentParser');
const { analyzeDocument } = require('./aiAnalyzer');
const { notify } = require('./notifier');

const ANALYSIS_UPDATE_KEYS = new Set(['provider', 'status', 'overall', 'grammar', 'structure', 'format', 'references', 'summary', 'report_json', 'error', 'analyzed_at']);

let chain = Promise.resolve();

async function loadConfig() {
  const rows = await getRows('SELECT `key`, value FROM system_config');
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

async function updateAnalysis(id, fields) {
  const entries = Object.entries(fields).filter(([k]) => ANALYSIS_UPDATE_KEYS.has(k));
  if (!entries.length) return;
  const sets = entries.map(([k]) => `\`${k}\` = ?`).join(', ');
  await runSql(`UPDATE analyses SET ${sets} WHERE id = ?`, [...entries.map(([, v]) => v), id]);
}

function serializeAnalysis(row) {
  if (!row) return null;
  let report = null;
  try { report = row.report_json ? JSON.parse(row.report_json) : null; } catch { report = null; }
  return {
    id: row.id, file_id: row.file_id, skripsi_id: row.skripsi_id, provider: row.provider,
    status: row.status, overall: row.overall, grammar: row.grammar, structure: row.structure,
    format: row.format, references: row.references, summary: row.summary, report,
    created_at: row.created_at, analyzed_at: row.analyzed_at, error: row.error,
  };
}

async function runAnalysis(analysisId) {
  const row = await getRow('SELECT * FROM analyses WHERE id = ?', [analysisId]);
  if (!row) return;
  const file = await getRow('SELECT * FROM files WHERE id = ?', [row.file_id]);
  const owner = await getRow('SELECT user_id FROM skripsi WHERE id = ?', [row.skripsi_id]);
  try {
    if (!file) throw new Error('Berkas naskah tidak ditemukan');
    const config = await loadConfig();
    const filePath = safeFilePath(file.filename);
    if (!filePath) throw new Error('Path berkas tidak valid');
    validateFileContent(filePath, file.original_name);
    const { text, meta } = await extractText(filePath);
    const aiConfig = {
      openaiEnabled: config.openai_enabled,
      openaiApiKey: config.openai_api_key,
      openaiModel: config.openai_model,
      openaiBaseUrl: config.openai_base_url,
      geminiEnabled: config.gemini_enabled,
      geminiApiKey: config.gemini_api_key,
      geminiModel: config.gemini_model,
      languagetoolEnabled: config.languagetool_enabled,
      languagetoolApiUrl: config.languagetool_api_url,
      languagetoolApiKey: config.languagetool_api_key,
    };
    const report = await analyzeDocument({ text, meta, filename: file.original_name, config: aiConfig });
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    await updateAnalysis(analysisId, {
      provider: report.provider, status: 'selesai',
      overall: report.scores.overall, grammar: report.scores.grammar,
      structure: report.scores.structure, format: report.scores.format,
      references: report.scores.references, summary: report.summary,
      report_json: JSON.stringify(report), analyzed_at: now,
    });
    await runSql('UPDATE skripsi SET updated_at = NOW() WHERE id = ?', [row.skripsi_id]);
    if (owner) notify('analisis', owner.user_id, {
      analysis_id: analysisId, skripsi_id: row.skripsi_id, status: 'selesai',
      overall: report.scores.overall, message: 'Analisis AI selesai — skor ' + report.scores.overall + '.',
    });
  } catch (e) {
    await updateAnalysis(analysisId, { status: 'gagal', error: e.message });
    if (owner) notify('analisis', owner.user_id, {
      analysis_id: analysisId, skripsi_id: row.skripsi_id, status: 'gagal',
      overall: null, message: 'Analisis AI gagal: ' + e.message,
    });
  }
}

// Masukkan ke antrean; pekerjaan berjalan berurutan (satu per satu).
function enqueueAnalysis(analysisId) {
  chain = chain.then(() => runAnalysis(analysisId)).catch((e) => {
    console.error('Analisis antrean gagal:', e.message);
  });
  return chain;
}

module.exports = { enqueueAnalysis, serializeAnalysis, loadConfig, updateAnalysis };