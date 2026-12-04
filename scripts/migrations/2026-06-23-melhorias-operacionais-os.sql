-- Melhorias operacionais para OS Sonorizacao
-- Data: 2026-06-23

DELIMITER $$

CREATE PROCEDURE add_column_if_missing(IN table_name_in VARCHAR(64), IN column_name_in VARCHAR(64), IN column_definition TEXT)
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = table_name_in
      AND COLUMN_NAME = column_name_in
  ) THEN
    SET @sql = CONCAT('ALTER TABLE `', table_name_in, '` ADD COLUMN `', column_name_in, '` ', column_definition);
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$

CREATE PROCEDURE add_index_if_missing(IN table_name_in VARCHAR(64), IN index_name_in VARCHAR(64), IN index_definition TEXT)
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = table_name_in
      AND INDEX_NAME = index_name_in
  ) THEN
    SET @sql = CONCAT('ALTER TABLE `', table_name_in, '` ADD ', index_definition);
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$

DELIMITER ;

CALL add_column_if_missing('requests', 'public_code', 'VARCHAR(20) NULL AFTER `protocol`');
CALL add_column_if_missing('requests', 'checklist_json', 'JSON NULL AFTER `adjustment_request`');
CALL add_index_if_missing('requests', 'uk_requests_public_code', 'UNIQUE KEY `uk_requests_public_code` (`public_code`)');

DROP PROCEDURE add_column_if_missing;
DROP PROCEDURE add_index_if_missing;

CREATE TABLE IF NOT EXISTS churches (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  church_code VARCHAR(30) NOT NULL,
  church_name VARCHAR(150) NOT NULL,
  city VARCHAR(80) NULL,
  district VARCHAR(80) NULL,
  area VARCHAR(80) NULL,
  pastor_name VARCHAR(120) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_churches_code (church_code),
  KEY idx_churches_city (city),
  KEY idx_churches_pastor (pastor_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS request_updates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id BIGINT UNSIGNED NOT NULL,
  author_type ENUM('pastor','admin','revisor','sistema') NOT NULL DEFAULT 'pastor',
  author_name VARCHAR(120) NULL,
  message TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_request_updates_request (request_id),
  CONSTRAINT fk_request_updates_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id BIGINT UNSIGNED NULL,
  channel ENUM('system','whatsapp','email') NOT NULL DEFAULT 'system',
  event VARCHAR(80) NOT NULL,
  recipient VARCHAR(120) NULL,
  message TEXT NOT NULL,
  status ENUM('queued','sent','failed','manual') NOT NULL DEFAULT 'queued',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_notification_logs_request (request_id),
  KEY idx_notification_logs_event (event),
  CONSTRAINT fk_notification_logs_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
