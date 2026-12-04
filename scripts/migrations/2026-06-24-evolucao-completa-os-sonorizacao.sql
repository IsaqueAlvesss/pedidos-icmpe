-- Evolucao completa da OS Sonorizacao
-- Data: 2026-06-24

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

DELIMITER ;

CALL add_column_if_missing('requests', 'issue_severity', "ENUM('Baixa','Media','Alta','Critica') NOT NULL DEFAULT 'Media' AFTER `issue_frequency`");
CALL add_column_if_missing('requests', 'video_link', 'VARCHAR(500) NULL AFTER `issue_severity`');
CALL add_column_if_missing('churches', 'contact', 'VARCHAR(60) NULL AFTER `pastor_name`');
CALL add_column_if_missing('churches', 'is_active', 'TINYINT(1) NOT NULL DEFAULT 1 AFTER `contact`');
CALL add_column_if_missing('notification_logs', 'sent_at', 'DATETIME NULL AFTER `status`');
CALL add_column_if_missing('notification_logs', 'provider_response', 'TEXT NULL AFTER `sent_at`');

DROP PROCEDURE add_column_if_missing;
