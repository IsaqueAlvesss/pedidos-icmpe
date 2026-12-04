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
  const rand = crypto.randomInt(1000, 10000);
  return `OS-${rand}`;
}

function generateCatalogCode(year, seq) {
  const padded = String(seq).padStart(6, '0');
  return `ICMPE-${year}-${padded}`;
}

module.exports = {
  generateProtocol,
  generateOsProtocol,
  generatePublicCode,
  generateCatalogCode
};
