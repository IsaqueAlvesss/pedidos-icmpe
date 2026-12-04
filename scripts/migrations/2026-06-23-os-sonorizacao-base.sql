-- Migration: OS Sonorizacao publica
-- Rode este arquivo uma vez no banco atual. Ele evita erro em colunas ja existentes.

DELIMITER $$

DROP PROCEDURE IF EXISTS add_column_if_missing $$
CREATE PROCEDURE add_column_if_missing(
  IN p_table_name VARCHAR(64),
  IN p_column_name VARCHAR(64),
  IN p_definition TEXT
)
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = p_table_name
      AND COLUMN_NAME = p_column_name
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE `', p_table_name, '` ADD COLUMN ', p_definition);
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END $$

DELIMITER ;

ALTER TABLE requests
  MODIFY requester_user_id INT UNSIGNED NULL,
  MODIFY status ENUM('PENDENTE','APROVADO','RECUSADO','ABERTA','EM_ANALISE','NECESSITA_AJUSTES','APROVADA_PARA_COMBENS','ENVIADA_AO_PRESBITERIO','OS_COMBENS_GERADA','CONCLUIDA') NOT NULL DEFAULT 'PENDENTE';

CALL add_column_if_missing('requests', 'church_name', "`church_name` VARCHAR(150) NULL AFTER pastor_name");
CALL add_column_if_missing('requests', 'area', "`area` VARCHAR(80) NULL AFTER district");
CALL add_column_if_missing('requests', 'budget_value_1', "`budget_value_1` DECIMAL(12,2) NULL AFTER area");
CALL add_column_if_missing('requests', 'budget_value_2', "`budget_value_2` DECIMAL(12,2) NULL AFTER budget_value_1");
CALL add_column_if_missing('requests', 'budget_value_3', "`budget_value_3` DECIMAL(12,2) NULL AFTER budget_value_2");
CALL add_column_if_missing('requests', 'os_kind', "`os_kind` ENUM('SOLICITACAO_MATERIAL','OS_SONORIZACAO') NOT NULL DEFAULT 'SOLICITACAO_MATERIAL' AFTER budget_value_3");
CALL add_column_if_missing('requests', 'sound_need_type', "`sound_need_type` ENUM('Manutencao','Aquisicao','Substituicao','Instalacao','Adequacao','Diagnostico','Outros') NULL AFTER os_kind");
CALL add_column_if_missing('requests', 'current_sound_status', "`current_sound_status` ENUM('Funcionando','Parcial','Sem som','Nao informado') NULL AFTER sound_need_type");
CALL add_column_if_missing('requests', 'equipment_console', "`equipment_console` VARCHAR(150) NULL AFTER current_sound_status");
CALL add_column_if_missing('requests', 'equipment_speakers', "`equipment_speakers` VARCHAR(150) NULL AFTER equipment_console");
CALL add_column_if_missing('requests', 'equipment_microphones', "`equipment_microphones` VARCHAR(150) NULL AFTER equipment_speakers");
CALL add_column_if_missing('requests', 'issue_frequency', "`issue_frequency` ENUM('Sempre','Alguns cultos','Eventual','Nao informado') NULL AFTER equipment_microphones");
CALL add_column_if_missing('requests', 'previous_attempts', "`previous_attempts` TEXT NULL AFTER issue_frequency");
CALL add_column_if_missing('requests', 'technical_opinion', "`technical_opinion` TEXT NULL AFTER previous_attempts");
CALL add_column_if_missing('requests', 'adjustment_request', "`adjustment_request` TEXT NULL AFTER technical_opinion");
CALL add_column_if_missing('requests', 'combens_code', "`combens_code` VARCHAR(80) NULL AFTER adjustment_request");
CALL add_column_if_missing('requests', 'combens_opened_by', "`combens_opened_by` INT UNSIGNED NULL AFTER combens_code");
CALL add_column_if_missing('requests', 'combens_opened_at', "`combens_opened_at` DATETIME NULL AFTER combens_opened_by");

DROP PROCEDURE IF EXISTS add_column_if_missing;

SET @idx_exists = (
  SELECT COUNT(1)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'requests'
    AND INDEX_NAME = 'idx_requests_combens_by'
);
SET @idx_sql = IF(@idx_exists = 0, 'ALTER TABLE requests ADD INDEX idx_requests_combens_by (combens_opened_by)', 'SELECT 1');
PREPARE stmt FROM @idx_sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @fk_exists = (
  SELECT COUNT(1)
  FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE()
    AND TABLE_NAME = 'requests'
    AND CONSTRAINT_NAME = 'fk_requests_combens_by'
    AND CONSTRAINT_TYPE = 'FOREIGN KEY'
);
SET @fk_sql = IF(@fk_exists = 0, 'ALTER TABLE requests ADD CONSTRAINT fk_requests_combens_by FOREIGN KEY (combens_opened_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE', 'SELECT 1');
PREPARE stmt FROM @fk_sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

