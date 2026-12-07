-- Inventário de equipamentos de som de cada igreja.
-- Só cria uma tabela nova. O servidor também cria sozinho ao iniciar (src/utils/autoMigrate.js).
CREATE TABLE IF NOT EXISTS church_equipment (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  church_code VARCHAR(30) NOT NULL,
  category VARCHAR(30) NOT NULL,
  description VARCHAR(150) NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  acquired_year SMALLINT UNSIGNED NULL,
  `condition` VARCHAR(20) NOT NULL DEFAULT 'Bom',
  notes VARCHAR(255) NULL,
  updated_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_church_equipment_church (church_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
