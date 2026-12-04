-- LIMPEZA das funções retiradas (orçamentos COMBENS e catálogo).
-- ATENÇÃO: apaga dados de forma permanente. FAÇA BACKUP ANTES:
--   mysqldump -u USUARIO -p NOME_DO_BANCO > backup-antes-limpeza.sql
-- Rode só depois de conferir que ninguém precisa mais desses dados.

DROP TABLE IF EXISTS request_combens_budgets;

-- Código antigo do catálogo: copia para o código COMBENS (se vazio) antes de apagar a coluna.
UPDATE requests SET combens_code = catalog_code WHERE (combens_code IS NULL OR combens_code = '') AND catalog_code IS NOT NULL;
ALTER TABLE requests DROP INDEX uk_requests_catalog;
ALTER TABLE requests DROP COLUMN catalog_code;
