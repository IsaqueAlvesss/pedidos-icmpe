const pool = require('../db');
const { IGREJAS_PE } = require('../data/igrejasPE');

async function syncChurchDirectory(connection = pool) {
  const values = [...IGREJAS_PE.values()].map(c => [
    c.church_code, c.church_name, c.city || null, c.district, c.area, c.pastor_name
  ]);
  if (values.length) {
    await connection.query(
      `INSERT INTO churches (church_code, church_name, city, district, area, pastor_name) VALUES ?
       ON DUPLICATE KEY UPDATE
         church_name = VALUES(church_name),
         district = VALUES(district),
         area = VALUES(area),
         pastor_name = VALUES(pastor_name),
         city = COALESCE(NULLIF(city, ''), VALUES(city))`, [values]
    );
  }
  return values.length;
}
module.exports = { syncChurchDirectory };
