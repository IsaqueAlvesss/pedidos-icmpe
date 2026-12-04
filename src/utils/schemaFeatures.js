// Detecta colunas criadas por migração, para o sistema funcionar antes e depois de rodá-la.
const pool = require('../db');

const cache = new Map();

async function hasColumn(table, column) {
  const key = `${table}.${column}`;
  if (cache.has(key)) return cache.get(key);
  try {
    const [rows] = await pool.query(
      'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1',
      [table, column]
    );
    // só guarda quando a coluna existe: assim, depois da migração, passa a ser usada sem reiniciar
    if (rows.length) cache.set(key, true);
    return rows.length > 0;
  } catch (err) {
    return false;
  }
}

async function hasTable(table) {
  const key = 'table:' + table;
  if (cache.has(key)) return true;
  try {
    const [rows] = await pool.query(
      'SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? LIMIT 1', [table]);
    if (rows.length) cache.set(key, true);
    return rows.length > 0;
  } catch (err) {
    return false;
  }
}

module.exports = { hasColumn, hasTable };
