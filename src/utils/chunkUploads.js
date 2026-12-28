// Envio em partes do portal público: pedido novo e resposta do pastor no acompanhamento.
// Cada parte é uma requisição curta (até 1 MB): o envio não esbarra no limite de 60 s do proxy
// e, se a internet cair, continua de onde parou. Os arquivos ficam numa pasta temporária até
// o pedido ser gravado; o que não for usado em 24 h é apagado.
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { matchesSignature, IMAGE_MAX_BYTES, VIDEO_MAX_BYTES } = require('../middleware/upload');

const TEMP_DIR = process.env.UPLOAD_TEMP_DIR || path.join(__dirname, '..', '..', 'uploads', 'envio-temp');
const CHUNK_MAX_BYTES = 1024 * 1024;
const TEMP_TTL_MS = 24 * 60 * 60 * 1000;
const TEMP_CAP_BYTES = 2 * 1024 * 1024 * 1024;
const CLEANUP_EVERY_MS = 60 * 60 * 1000;
const MAX_FILES = 12;
const ID_PATTERN = /^[a-f0-9]{32}$/;

const RULES = {
  fotos: {
    max: IMAGE_MAX_BYTES || 10 * 1024 * 1024,
    types: { 'image/jpeg': '.jpg', 'image/png': '.png' },
    typeError: 'Envie fotos JPG ou PNG.',
    sizeError: 'Cada foto pode ter no máximo 10MB.'
  },
  video: {
    max: VIDEO_MAX_BYTES || 100 * 1024 * 1024,
    types: { 'video/mp4': '.mp4', 'video/quicktime': '.mov', 'video/webm': '.webm', 'video/3gpp': '.3gp' },
    typeError: 'O vídeo deve estar em MP4, MOV, WEBM ou 3GP.',
    sizeError: 'O vídeo passa de 100MB. Grave um trecho mais curto (até 1 minuto) ou envie pelo link do YouTube/Drive.'
  },
  // Quadro do vídeo capturado no navegador, usado como capa no painel e no relatório.
  capa: {
    max: 3 * 1024 * 1024,
    types: { 'image/jpeg': '.jpg' },
    typeError: 'Capa do vídeo inválida.',
    sizeError: 'Capa do vídeo grande demais.'
  },
  // Resposta do pastor na página de acompanhamento: fotos novas ou documentos em PDF.
  complementos: {
    max: IMAGE_MAX_BYTES || 10 * 1024 * 1024,
    types: { 'image/jpeg': '.jpg', 'image/png': '.png', 'application/pdf': '.pdf' },
    typeError: 'Envie fotos JPG ou PNG, ou arquivos PDF.',
    sizeError: 'Cada arquivo pode ter no máximo 10MB.'
  }
};

class UploadError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code || 'upload_error';
  }
}

const EXPIRED_MESSAGE = 'Alguns arquivos expiraram no servidor. Toque em Enviar de novo para mandá-los outra vez.';
const partPath = (id) => path.join(TEMP_DIR, `${id}.part`);
const metaPath = (id) => path.join(TEMP_DIR, `${id}.json`);

let lastCleanup = 0;
let reserved = { at: 0, bytes: 0 };

function cleanName(name, fallback) {
  const text = String(name || '').replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (text || fallback).slice(-120);
}

async function readMeta(id) {
  if (!ID_PATTERN.test(String(id || ''))) throw new UploadError(404, EXPIRED_MESSAGE, 'not_found');
  try {
    return JSON.parse(await fsp.readFile(metaPath(id), 'utf8'));
  } catch (err) {
    throw new UploadError(404, EXPIRED_MESSAGE, 'not_found');
  }
}

// Apaga envios parados há mais de 24 h (conta a última parte recebida, não só o início).
async function cleanupExpired(now = Date.now()) {
  lastCleanup = now;
  let names = [];
  try { names = await fsp.readdir(TEMP_DIR); } catch (err) { return 0; }
  const latest = new Map();
  for (const name of names) {
    const id = name.replace(/\.(part|json)$/, '');
    try {
      const { mtimeMs } = await fsp.stat(path.join(TEMP_DIR, name));
      latest.set(id, Math.max(latest.get(id) || 0, mtimeMs));
    } catch (err) { /* já removido */ }
  }
  let removed = 0;
  for (const [id, mtime] of latest) {
    if (now - mtime <= TEMP_TTL_MS) continue;
    for (const target of [partPath(id), metaPath(id)]) {
      await fsp.unlink(target).then(() => { removed += 1; }, () => {});
    }
  }
  reserved = { at: 0, bytes: 0 };
  return removed;
}

// Espaço já prometido a envios em andamento (soma do tamanho declarado de cada um).
async function reservedBytes() {
  if (Date.now() - reserved.at < 60 * 1000) return reserved.bytes;
  let total = 0;
  let names = [];
  try { names = await fsp.readdir(TEMP_DIR); } catch (err) { names = []; }
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    try { total += Number(JSON.parse(await fsp.readFile(path.join(TEMP_DIR, name), 'utf8')).size) || 0; } catch (err) { /* ignora */ }
  }
  reserved = { at: Date.now(), bytes: total };
  return total;
}

async function startUpload({ field, name, type, size }) {
  const rule = RULES[field];
  if (!rule) throw new UploadError(400, 'Tipo de envio inválido.', 'bad_field');
  const mime = String(type || '').toLowerCase();
  const ext = rule.types[mime];
  if (!ext) throw new UploadError(400, rule.typeError, 'bad_type');
  const bytes = Number(size);
  if (!Number.isSafeInteger(bytes) || bytes <= 0) throw new UploadError(400, 'Arquivo vazio ou inválido.', 'bad_size');
  if (bytes > rule.max) throw new UploadError(413, rule.sizeError, 'too_large');

  await fsp.mkdir(TEMP_DIR, { recursive: true });
  if (Date.now() - lastCleanup > CLEANUP_EVERY_MS) await cleanupExpired();
  if ((await reservedBytes()) + bytes > TEMP_CAP_BYTES) {
    throw new UploadError(503, 'Muitos envios ao mesmo tempo agora. Aguarde alguns minutos e toque em Enviar de novo.', 'busy');
  }

  const id = crypto.randomBytes(16).toString('hex');
  const meta = { field, name: cleanName(name, `${field}${ext}`), type: mime, ext, size: bytes, created: Date.now() };
  await fsp.writeFile(partPath(id), Buffer.alloc(0), { flag: 'wx' });
  await fsp.writeFile(metaPath(id), JSON.stringify(meta), { flag: 'wx' });
  reserved.bytes += bytes;
  return { id, chunkSize: CHUNK_MAX_BYTES };
}

// Grava a parte na posição informada. Se o navegador repetir uma parte que já chegou
// (a resposta se perdeu), devolve quanto o servidor já tem para ele continuar dali.
async function appendChunk(id, offset, chunk) {
  const meta = await readMeta(id);
  if (!Buffer.isBuffer(chunk) || chunk.length === 0) throw new UploadError(400, 'Parte vazia.', 'empty_chunk');
  if (chunk.length > CHUNK_MAX_BYTES) throw new UploadError(413, 'Parte grande demais.', 'chunk_too_large');
  let handle;
  try {
    handle = await fsp.open(partPath(id), 'r+');
  } catch (err) {
    throw new UploadError(404, EXPIRED_MESSAGE, 'not_found');
  }
  try {
    const { size: current } = await handle.stat();
    const start = Number(offset);
    if (!Number.isSafeInteger(start) || start !== current) return { received: current, size: meta.size, conflict: true };
    if (current + chunk.length > meta.size) throw new UploadError(400, 'O arquivo ficou maior do que o informado.', 'overflow');
    await handle.write(chunk, 0, chunk.length, current);
    return { received: current + chunk.length, size: meta.size };
  } finally {
    await handle.close();
  }
}

async function readHead(filePath) {
  const handle = await fsp.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(32);
    const { bytesRead } = await handle.read(buffer, 0, 32, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

// Confere os envios completos e move para a pasta definitiva, no mesmo formato do multer.
// options.maxFiles e options.tooMany ajustam o limite; options.fields restringe os tipos de envio aceitos.
async function claimUploads(ids, destDir, options = {}) {
  const list = [...new Set([].concat(ids || []).map(String))];
  if (!list.length) return [];
  if (list.length > (options.maxFiles || MAX_FILES)) {
    throw new UploadError(400, options.tooMany || 'Envie de 3 a 10 fotos e, se quiser, 1 vídeo.', 'too_many');
  }

  const ready = [];
  for (const id of list) {
    let meta;
    try { meta = await readMeta(id); } catch (err) { throw new UploadError(409, EXPIRED_MESSAGE, 'uploads_missing'); }
    if (options.fields && !options.fields.includes(meta.field)) throw new UploadError(400, 'Tipo de envio inválido.', 'bad_field');
    let stat;
    try { stat = await fsp.stat(partPath(id)); } catch (err) { throw new UploadError(409, EXPIRED_MESSAGE, 'uploads_missing'); }
    if (stat.size !== meta.size) throw new UploadError(409, 'Um dos arquivos não chegou completo. Toque em Enviar de novo.', 'uploads_missing');
    if (!matchesSignature(await readHead(partPath(id)), meta.type)) {
      const rule = RULES[meta.field];
      throw new UploadError(400, `O arquivo "${meta.name}" está danificado ou não é do tipo informado. ${rule ? rule.typeError : ''}`.trim(), 'bad_file');
    }
    ready.push({ id, meta });
  }

  await fsp.mkdir(destDir, { recursive: true });
  const claimed = [];
  try {
    for (const { id, meta } of ready) {
      const filename = `${crypto.randomBytes(16).toString('hex')}${meta.ext}`;
      const target = path.join(destDir, filename);
      await fsp.rename(partPath(id), target);
      claimed.push({
        id,
        file: { fieldname: meta.field, originalname: meta.name, filename, path: target, mimetype: meta.type, size: meta.size }
      });
    }
  } catch (err) {
    for (const { id, file } of claimed) await fsp.rename(file.path, partPath(id)).catch(() => {});
    console.error(err);
    throw new UploadError(500, 'Não foi possível preparar os arquivos. Toque em Enviar de novo.', 'claim_failed');
  }
  for (const { id } of claimed) await fsp.unlink(metaPath(id)).catch(() => {});
  reserved = { at: 0, bytes: 0 };
  return claimed.map((entry) => entry.file);
}

module.exports = {
  TEMP_DIR,
  CHUNK_MAX_BYTES,
  UploadError,
  startUpload,
  appendChunk,
  claimUploads,
  cleanupExpired
};
