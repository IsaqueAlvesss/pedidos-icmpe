// Gera uma cópia completa do banco em SQL (compactado .sql.gz), linha a linha,
// sem carregar tudo na memória. Restaurar: gunzip -c arquivo.sql.gz | mysql nome_do_banco
const zlib = require('zlib');
const mysql = require('mysql2');
const pool = require('../db');

const SKIP_DATA = new Set(['sessions']); // sessões de login não precisam ir para o backup

function writeAsync(stream, chunk) {
  return stream.write(chunk) ? Promise.resolve() : new Promise((resolve) => stream.once('drain', resolve));
}

async function streamBackup(output) {
  const gzip = zlib.createGzip();
  gzip.pipe(output);
  const conn = await pool.getConnection();
  try {
    const [[{ db }]] = await conn.query('SELECT DATABASE() AS db');
    await writeAsync(gzip, `-- Backup do banco ${db} gerado em ${new Date().toISOString()}\n` +
      'SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\n\n');
    const [tables] = await conn.query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'");
    for (const row of tables) {
      const table = Object.values(row)[0];
      const [[create]] = await conn.query('SHOW CREATE TABLE ??', [table]);
      await writeAsync(gzip, `DROP TABLE IF EXISTS \`${table}\`;\n${create['Create Table']};\n\n`);
      if (SKIP_DATA.has(table)) continue;
      // lê a tabela em fluxo, sem carregar tudo
      const raw = conn.connection; // conexão "callback" do mysql2, que permite stream
      await new Promise((resolve, reject) => {
        const query = raw.query(mysql.format('SELECT * FROM ??', [table]));
        let batch = [];
        const flush = async () => {
          if (!batch.length) return;
          const lines = batch.map((r) => '(' + Object.values(r).map((v) => mysql.escape(v)).join(', ') + ')');
          batch = [];
          await writeAsync(gzip, `INSERT INTO \`${table}\` VALUES\n${lines.join(',\n')};\n`);
        };
        query.on('result', async (r) => {
          batch.push(r);
          if (batch.length >= 200) { raw.pause(); await flush(); raw.resume(); }
        });
        query.on('error', reject);
        query.on('end', async () => { try { await flush(); await writeAsync(gzip, '\n'); resolve(); } catch (e) { reject(e); } });
      });
    }
    await writeAsync(gzip, 'SET FOREIGN_KEY_CHECKS = 1;\n');
  } finally {
    conn.release();
    gzip.end();
  }
}

module.exports = { streamBackup };
