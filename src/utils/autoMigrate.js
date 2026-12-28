// Ajustes de estrutura que só ACRESCENTAM (colunas que aceitam vazio e tabelas novas).
// Rodam ao iniciar o servidor e só fazem algo quando o item ainda não existe,
// então é seguro rodar em toda publicação. Nada aqui apaga ou altera dados.
const pool = require('../db');

async function columnExists(table, column) {
  const [rows] = await pool.query(
    'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1',
    [table, column]
  );
  return rows.length > 0;
}

async function indexExists(table, index) {
  const [rows] = await pool.query(
    'SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1',
    [table, index]
  );
  return rows.length > 0;
}

const STEPS = [
  {
    name: 'requests.church_needs (o que a igreja precisa)',
    needed: async () => !(await columnExists('requests', 'church_needs')),
    sql: ['ALTER TABLE requests ADD COLUMN church_needs TEXT NULL AFTER description']
  },
  {
    name: 'requests.urgent_* (pedido urgente)',
    needed: async () => !(await columnExists('requests', 'urgent_at')),
    sql: [`ALTER TABLE requests
      ADD COLUMN urgent_at DATETIME NULL AFTER status,
      ADD COLUMN urgent_reason VARCHAR(255) NULL AFTER urgent_at,
      ADD COLUMN urgent_by INT UNSIGNED NULL AFTER urgent_reason`]
  },
  {
    name: 'índice de pedidos urgentes',
    needed: async () => (await columnExists('requests', 'urgent_at')) && !(await indexExists('requests', 'idx_requests_urgent')),
    sql: ['ALTER TABLE requests ADD KEY idx_requests_urgent (urgent_at)']
  },
  {
    name: 'tabela request_notes (anotações internas)',
    needed: async () => true,
    sql: [`CREATE TABLE IF NOT EXISTS request_notes (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      request_id BIGINT UNSIGNED NOT NULL,
      user_id INT UNSIGNED NULL,
      author_name VARCHAR(120) NULL,
      body TEXT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_request_notes_request (request_id),
      CONSTRAINT fk_request_notes_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`]
  },
  {
    name: 'tabela church_maintenance (histórico de manutenção)',
    needed: async () => true,
    sql: [`CREATE TABLE IF NOT EXISTS church_maintenance (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      church_code VARCHAR(30) NOT NULL,
      request_id BIGINT UNSIGNED NULL,
      done_at DATE NOT NULL,
      kind VARCHAR(30) NOT NULL,
      equipment VARCHAR(150) NOT NULL,
      description TEXT NULL,
      cost DECIMAL(10,2) NULL,
      user_id INT UNSIGNED NULL,
      author_name VARCHAR(120) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_church_maintenance_church (church_code, done_at),
      KEY idx_church_maintenance_request (request_id),
      CONSTRAINT fk_church_maintenance_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE SET NULL ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`]
  },
  {
    name: 'tabela church_equipment (equipamentos de cada igreja)',
    needed: async () => true,
    sql: [`CREATE TABLE IF NOT EXISTS church_equipment (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      church_code VARCHAR(30) NOT NULL,
      category VARCHAR(30) NOT NULL,
      description VARCHAR(150) NOT NULL,
      quantity SMALLINT UNSIGNED NOT NULL DEFAULT 1,
      acquired_year SMALLINT UNSIGNED NULL,
      \`condition\` VARCHAR(20) NOT NULL DEFAULT 'Bom',
      notes VARCHAR(255) NULL,
      updated_by INT UNSIGNED NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_church_equipment_church (church_code)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`]
  },
  {
    name: 'tabela reply_templates (respostas prontas)',
    needed: async () => true,
    sql: [`CREATE TABLE IF NOT EXISTS reply_templates (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      kind VARCHAR(20) NOT NULL,
      label VARCHAR(60) NOT NULL,
      body TEXT NOT NULL,
      sort_order INT NOT NULL DEFAULT 0,
      updated_by INT UNSIGNED NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_reply_templates_kind (kind, sort_order)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`]
  },
  {
    // Um quadro de cada vídeo (JPEG), usado como capa no painel, no link do vídeo e no relatório em PDF.
    // Fica fora de request_files para nunca ser contado nem listado como foto.
    name: 'tabela request_video_covers (capa dos vídeos)',
    needed: async () => true,
    sql: [`CREATE TABLE IF NOT EXISTS request_video_covers (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      request_id BIGINT UNSIGNED NOT NULL,
      video_file_id BIGINT UNSIGNED NOT NULL,
      size_bytes INT UNSIGNED NOT NULL,
      duration_seconds INT UNSIGNED NULL,
      image_data MEDIUMBLOB NOT NULL,
      source VARCHAR(20) NOT NULL DEFAULT 'envio',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_request_video_covers_file (video_file_id),
      KEY idx_request_video_covers_request (request_id),
      CONSTRAINT fk_request_video_covers_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`]
  }
];

async function runAutoMigrations(log = console) {
  for (const step of STEPS) {
    try {
      if (!(await step.needed())) continue;
      for (const sql of step.sql) await pool.query(sql);
      if (!/^tabela/.test(step.name)) log.log('[estrutura] aplicado:', step.name);
    } catch (err) {
      // Não derruba o site: a função que depende do item continua desligada até resolver.
      log.error('[estrutura] falhou:', step.name, '-', err.code || err.message);
    }
  }
}

module.exports = { runAutoMigrations };
