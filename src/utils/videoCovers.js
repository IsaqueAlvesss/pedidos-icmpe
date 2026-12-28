// Capa dos vídeos: um quadro em JPEG mostrado no painel, na página do vídeo e no relatório em PDF.
// Fica numa tabela própria (request_video_covers), então nunca é contada nem listada como foto.
// Tudo aqui é opcional: sem a tabela, ou se algo falhar, o pedido segue normalmente sem capa.
const fs = require('fs/promises');
const pool = require('../db');
const { hasTable } = require('./schemaFeatures');

const TABLE = 'request_video_covers';
const COVER_MAX_BYTES = 3 * 1024 * 1024;

function isJpeg(buffer) {
  return Buffer.isBuffer(buffer) && buffer.length > 100 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
}

function cleanDuration(value) {
  const seconds = Math.round(Number(value));
  return Number.isFinite(seconds) && seconds > 0 && seconds < 36000 ? seconds : null;
}

async function saveVideoCover({ requestId, videoFileId, buffer, durationSeconds = null, source = 'envio' }) {
  if (!requestId || !videoFileId || !isJpeg(buffer) || buffer.length > COVER_MAX_BYTES) return false;
  if (!(await hasTable(TABLE))) return false;
  await pool.query(
    `INSERT INTO request_video_covers (request_id, video_file_id, size_bytes, duration_seconds, image_data, source)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE size_bytes = VALUES(size_bytes),
       duration_seconds = COALESCE(VALUES(duration_seconds), duration_seconds),
       image_data = VALUES(image_data), source = VALUES(source), created_at = CURRENT_TIMESTAMP`,
    [requestId, videoFileId, buffer.length, cleanDuration(durationSeconds), buffer, String(source).slice(0, 20)]
  );
  return true;
}

// Envio do formulário: lê a capa que chegou em partes, grava no banco e apaga o arquivo do disco.
async function saveVideoCoverFile({ file, ...details }) {
  if (!file || !file.path) return false;
  try {
    const buffer = await fs.readFile(file.path);
    return await saveVideoCover({ ...details, buffer });
  } catch (err) {
    console.warn('[capa do vídeo] não foi salva:', err.code || err.message);
    return false;
  } finally {
    await fs.unlink(file.path).catch(() => {});
  }
}

// Capas de um pedido, pelo id do vídeo. Sem a imagem, a não ser que peça (relatório em PDF).
async function coversForRequest(requestId, { withData = false } = {}) {
  if (!(await hasTable(TABLE))) return new Map();
  const [rows] = await pool.query(
    `SELECT video_file_id, size_bytes, duration_seconds, created_at${withData ? ', image_data' : ''}
     FROM request_video_covers WHERE request_id = ?`,
    [requestId]
  );
  return new Map((rows || []).map((row) => [Number(row.video_file_id), row]));
}

async function coverForVideo(videoFileId) {
  if (!(await hasTable(TABLE))) return null;
  const [rows] = await pool.query(
    'SELECT video_file_id, size_bytes, duration_seconds, image_data, created_at FROM request_video_covers WHERE video_file_id = ? LIMIT 1',
    [videoFileId]
  );
  return (rows && rows[0]) || null;
}

module.exports = {
  COVER_MAX_BYTES,
  isJpeg,
  cleanDuration,
  saveVideoCover,
  saveVideoCoverFile,
  coversForRequest,
  coverForVideo
};
