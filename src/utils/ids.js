const crypto = require('crypto');

function generateProtocol() {
  const now = new Date();
  const stamp = now.toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `REQ-${stamp}-${rand}`;
}

function generateOsProtocol() {
  const now = new Date();
  const year = now.getFullYear();
  const stamp = now.toISOString().replace(/[-:T.Z]/g, '').slice(4, 14);
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `OS-${year}-${stamp}-${rand}`;
}

function generatePublicCode() {
  const rand = crypto.randomBytes(8).toString('hex').toUpperCase();
  return `OS-${rand}`;
}

// Aceita o código com ou sem prefixo e preserva protocolos completos.
function normalizeOsIdentifier(value) {
  const text = String(value || '').trim().toUpperCase().replace(/\s+/g, '');
  if (/^(?:OS-?)?[A-F0-9]{16}$/.test(text)) return `OS-${text.replace(/^OS-?/, '')}`;
  if (/^\d{3,6}$/.test(text)) return `OS-${text}`;
  if (/^OS\d{3,6}$/.test(text)) return `OS-${text.slice(2)}`;
  return text;
}

function generateCatalogCode(year, seq) {
  const padded = String(seq).padStart(6, '0');
  return `ICMPE-${year}-${padded}`;
}

module.exports = {
  generateProtocol,
  generateOsProtocol,
  generatePublicCode,
  normalizeOsIdentifier,
  generateCatalogCode
};
