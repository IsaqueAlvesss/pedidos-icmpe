-- Orcamentos internos para pacote COMBENS por OS
-- Data: 2026-06-24

ALTER TABLE requests
  MODIFY status ENUM('PENDENTE','APROVADO','RECUSADO','ABERTA','EM_ANALISE','NECESSITA_AJUSTES','ORCAMENTANDO','PRONTA_PARA_COMBENS','APROVADA_PARA_COMBENS','ENVIADA_AO_PRESBITERIO','OS_COMBENS_GERADA','CONCLUIDA') NOT NULL DEFAULT 'PENDENTE';

CREATE TABLE IF NOT EXISTS request_combens_budgets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id BIGINT UNSIGNED NOT NULL,
  file_id BIGINT UNSIGNED NULL,
  supplier_name VARCHAR(160) NOT NULL,
  item_description TEXT NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  notes TEXT NULL,
  is_recommended TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_combens_budgets_request (request_id),
  KEY idx_combens_budgets_file (file_id),
  KEY idx_combens_budgets_created_by (created_by),
  CONSTRAINT fk_combens_budgets_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_combens_budgets_file FOREIGN KEY (file_id) REFERENCES request_files(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_combens_budgets_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE generated_documents
  MODIFY document_type ENUM('os_pdf','reports_pdf','combens_package_pdf') NOT NULL;
