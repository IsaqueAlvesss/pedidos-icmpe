const crypto = require('crypto');

function generateProtocol() {
  const now = new Date();
  const stamp = now.toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `REQ-${stamp}-${rand}`;
}

function generateCatalogCode(year, seq) {
  const padded = String(seq).padStart(6, '0');
  return `ICMPE-${year}-${padded}`;
}

module.exports = {
  generateProtocol,
  generateCatalogCode
};
