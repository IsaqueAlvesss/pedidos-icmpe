const pool = require('../db');
const { IGREJAS_PE } = require('../data/igrejasPE');

// Inclui as igrejas da relação oficial e completa só os campos vazios:
// o que foi editado no painel (ex.: troca de pastor) nunca é sobrescrito.

async function syncChurchDirectory(connection = pool) {
  const values = [...IGREJAS_PE.values()].map(c => [
    c.church_code, c.church_name, c.city || null, c.district, c.area, c.pastor_name
  ]);
  if (values.length) {
    await connection.query(
      `INSERT INTO churches (church_code, church_name, city, district, area, pastor_name) VALUES ?
       ON DUPLICATE KEY UPDATE
         church_name = COALESCE(NULLIF(church_name, ''), VALUES(church_name)),
         district = COALESCE(NULLIF(district, ''), VALUES(district)),
         area = COALESCE(NULLIF(area, ''), VALUES(area)),
         pastor_name = COALESCE(NULLIF(pastor_name, ''), VALUES(pastor_name)),
         city = COALESCE(NULLIF(city, ''), VALUES(city))`, [values]
    );
  }
  return values.length;
}
module.exports = { syncChurchDirectory };
