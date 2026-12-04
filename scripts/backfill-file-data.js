require('dotenv').config();
const fs = require('fs/promises');
const path = require('path');
const pool = require('../src/db');

const orcamentosDir = path.join(__dirname, '..', 'uploads', 'orcamentos');
const anexosDir = path.join(__dirname, '..', 'uploads', 'anexos');

async function main() {
  const [files] = await pool.query(
    `SELECT id, file_type, stored_name, original_name
     FROM request_files
     WHERE file_data IS NULL
     ORDER BY id ASC`
  );

  let updated = 0;
  let missing = 0;

  for (const file of files) {
    const baseDir = file.file_type === 'anexo' ? anexosDir : orcamentosDir;
    const filePath = path.join(baseDir, file.stored_name);

    try {
      const data = await fs.readFile(filePath);
      await pool.query(
        'UPDATE request_files SET file_data = ? WHERE id = ?',
        [data, file.id]
      );
      updated += 1;
      console.log(`OK ${file.id} - ${file.original_name}`);
    } catch (err) {
      missing += 1;
      console.warn(`Arquivo não encontrado ${file.id} - ${filePath}`);
    }
  }

  console.log(`Concluído. Atualizados: ${updated}. Não encontrados: ${missing}.`);
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
