// Link do vídeo para o pastor: endereço assinado, que abre sem login e vale por um tempo (90 dias).
// Formato: /v/<id do vídeo>-<último dia válido>-<assinatura>. O id e o dia vão em base 36;
// a assinatura (HMAC com a chave da sessão) impede trocar o id para ver o vídeo de outro pedido.
const crypto = require('crypto');

const DAY_MS = 24 * 60 * 60 * 1000;
const LINK_DAYS = 90;
const TOKEN_RE = /^([0-9a-z]{1,11})-([0-9a-z]{1,6})-([A-Za-z0-9_-]{22})$/;

function signingKey() {
  const base = process.env.SESSION_SECRET || 'troque-esta-chave';
  return crypto.createHmac('sha256', base).update('icmpe:link-do-video:v1').digest();
}

function signature(payload) {
  return crypto.createHmac('sha256', signingKey()).update(payload).digest('base64url').slice(0, 22);
}

function lastValidDate(lastDay) {
  return new Date(lastDay * DAY_MS);
}

function createVideoToken(fileId, { days = LINK_DAYS, now = Date.now() } = {}) {
  const id = Number(fileId);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Vídeo sem id válido.');
  const lastDay = Math.floor(now / DAY_MS) + days;
  const payload = `${id.toString(36)}-${lastDay.toString(36)}`;
  return `${payload}-${signature(payload)}`;
}

// { ok, fileId, validUntil } ou { ok: false, reason: 'invalid' | 'expired' }
function readVideoToken(token, now = Date.now()) {
  const match = TOKEN_RE.exec(String(token || ''));
  if (!match) return { ok: false, reason: 'invalid' };
  const payload = `${match[1]}-${match[2]}`;
  const expected = Buffer.from(signature(payload));
  const given = Buffer.from(match[3]);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return { ok: false, reason: 'invalid' };
  const fileId = parseInt(match[1], 36);
  const lastDay = parseInt(match[2], 36);
  if (!Number.isSafeInteger(fileId) || fileId <= 0) return { ok: false, reason: 'invalid' };
  const validUntil = lastValidDate(lastDay);
  if (now >= (lastDay + 1) * DAY_MS) return { ok: false, reason: 'expired', fileId, validUntil };
  return { ok: true, fileId, validUntil };
}

// Link completo, com a data (dd/mm/aaaa) até quando abre.
function videoShareLink(siteUrl, fileId, options = {}) {
  const token = createVideoToken(fileId, options);
  const { validUntil } = readVideoToken(token, options.now);
  return {
    token,
    url: `${String(siteUrl || '').replace(/\/+$/, '')}/v/${token}`,
    validUntil,
    validUntilLabel: formatDay(validUntil)
  };
}

function formatDay(date) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
}

module.exports = { LINK_DAYS, createVideoToken, readVideoToken, videoShareLink, formatDay };
