-- Migration: padronizar OS Sonorizacao como fluxo principal
-- Rode se o banco ja tiver registros de uma nomenclatura anterior.

SET @legacy_os_kind = CONCAT('PRE', '_OS', '_SONORIZACAO');
SET @ddl = CONCAT(
  "ALTER TABLE requests MODIFY os_kind ENUM('SOLICITACAO_MATERIAL','",
  @legacy_os_kind,
  "','OS_SONORIZACAO') NOT NULL DEFAULT 'SOLICITACAO_MATERIAL'"
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @update_sql = CONCAT(
  "UPDATE requests SET os_kind = 'OS_SONORIZACAO' WHERE os_kind = '",
  @legacy_os_kind,
  "'"
);
PREPARE stmt FROM @update_sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

ALTER TABLE requests
  MODIFY os_kind ENUM('SOLICITACAO_MATERIAL','OS_SONORIZACAO') NOT NULL DEFAULT 'SOLICITACAO_MATERIAL';
