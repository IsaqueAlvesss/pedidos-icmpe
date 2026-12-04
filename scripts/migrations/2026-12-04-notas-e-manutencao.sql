-- Anotações internas dos pedidos (só a equipe vê) e histórico de manutenção por igreja.
-- Só cria tabelas novas; não altera nem apaga dados existentes.

CREATE TABLE IF NOT EXISTS request_notes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id BIGINT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NULL,
  author_name VARCHAR(120) NULL,
  body TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_request_notes_request (request_id),
  CONSTRAINT fk_request_notes_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS church_maintenance (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
