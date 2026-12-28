-- Schema for pedidos-icmpe
-- Charset: utf8mb4

CREATE DATABASE IF NOT EXISTS pedidos_icmpe
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE pedidos_icmpe;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(50) NOT NULL,
  name VARCHAR(120) NOT NULL,
  church_name VARCHAR(150) NULL,
  pastor_name VARCHAR(120) NULL,
  phone VARCHAR(40) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('membro','revisor','admin') NOT NULL DEFAULT 'membro',
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  approved_by INT UNSIGNED NULL,
  approved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_users_username (username),
  KEY idx_users_approved_by (approved_by),
  CONSTRAINT fk_users_approved_by FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  protocol VARCHAR(40) NOT NULL,
  public_code VARCHAR(20) NULL,
  requester_user_id INT UNSIGNED NULL,
  requester_name VARCHAR(120) NOT NULL,
  pastor_name VARCHAR(120) NOT NULL,
  church_name VARCHAR(150) NOT NULL,
  church_code VARCHAR(30) NOT NULL,
  contact VARCHAR(60) NOT NULL,
  city VARCHAR(80) NOT NULL,
  district VARCHAR(80) NOT NULL,
  area VARCHAR(80) NOT NULL,
  budget_value_1 DECIMAL(12,2) NULL,
  budget_value_2 DECIMAL(12,2) NULL,
  budget_value_3 DECIMAL(12,2) NULL,
  os_kind ENUM('SOLICITACAO_MATERIAL','OS_SONORIZACAO') NOT NULL DEFAULT 'SOLICITACAO_MATERIAL',
  sound_need_type ENUM('Manutencao','Aquisicao','Substituicao','Instalacao','Adequacao','Diagnostico','Outros') NULL,
  current_sound_status ENUM('Funcionando','Parcial','Sem som','Nao informado') NULL,
  equipment_console VARCHAR(150) NULL,
  equipment_speakers VARCHAR(150) NULL,
  equipment_microphones VARCHAR(150) NULL,
  issue_frequency ENUM('Sempre','Alguns cultos','Eventual','Nao informado') NULL,
  issue_severity ENUM('Baixa','Media','Alta','Critica') NOT NULL DEFAULT 'Media',
  video_link VARCHAR(500) NULL,
  previous_attempts TEXT NULL,
  technical_opinion TEXT NULL,
  adjustment_request TEXT NULL,
  checklist_json JSON NULL,
  combens_code VARCHAR(80) NULL,
  combens_opened_by INT UNSIGNED NULL,
  combens_opened_at DATETIME NULL,
  category ENUM('Som','Projecao','Instrumentos','Informatica','Mobiliario','Outros') NOT NULL,
  description TEXT NOT NULL,
  church_needs TEXT NULL,
  public_technical_note TEXT NULL,
  planning_year SMALLINT UNSIGNED NULL,
  planning_semester TINYINT UNSIGNED NULL,
  priority ENUM('Baixa','Media','Alta') NOT NULL,
  needed_date DATE NULL,
  status ENUM('PENDENTE','APROVADO','RECUSADO','ABERTA','EM_ANALISE','NECESSITA_AJUSTES','ORCAMENTANDO','PRONTA_PARA_COMBENS','APROVADA_PARA_COMBENS','ENVIADA_AO_PRESBITERIO','OS_COMBENS_GERADA','CONCLUIDA') NOT NULL DEFAULT 'PENDENTE',
  urgent_at DATETIME NULL,
  urgent_reason VARCHAR(255) NULL,
  urgent_by INT UNSIGNED NULL,
  admin_notes TEXT NULL,
  rejected_reason TEXT NULL,
  approved_by INT UNSIGNED NULL,
  approved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_requests_protocol (protocol),
  UNIQUE KEY uk_requests_public_code (public_code),
  KEY idx_requests_user (requester_user_id),
  KEY idx_requests_status (status),
  KEY idx_requests_church (church_code),
  KEY idx_requests_planning (planning_year, planning_semester),
  KEY idx_requests_city (city),
  KEY idx_requests_pastor (pastor_name),
  KEY idx_requests_created (created_at),
  KEY idx_requests_combens_by (combens_opened_by),
  CONSTRAINT fk_requests_user FOREIGN KEY (requester_user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_requests_approved_by FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_requests_combens_by FOREIGN KEY (combens_opened_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS churches (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  church_code VARCHAR(30) NOT NULL,
  church_name VARCHAR(150) NOT NULL,
  city VARCHAR(80) NULL,
  district VARCHAR(80) NULL,
  area VARCHAR(80) NULL,
  pastor_name VARCHAR(120) NULL,
  contact VARCHAR(60) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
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
  sent_at DATETIME NULL,
  provider_response TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_notification_logs_request (request_id),
  KEY idx_notification_logs_event (event),
  CONSTRAINT fk_notification_logs_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS request_files (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id BIGINT UNSIGNED NOT NULL,
  file_type ENUM('orcamento','anexo') NOT NULL DEFAULT 'orcamento',
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  size_bytes BIGINT UNSIGNED NOT NULL,
  file_data LONGBLOB NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_request_files_request (request_id),
  CONSTRAINT fk_request_files_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS generated_documents (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id BIGINT UNSIGNED NULL,
  user_id INT UNSIGNED NULL,
  document_type ENUM('os_pdf','reports_pdf','combens_package_pdf') NOT NULL,
  filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL DEFAULT 'application/pdf',
  size_bytes BIGINT UNSIGNED NOT NULL,
  file_data LONGBLOB NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_generated_documents_request (request_id),
  KEY idx_generated_documents_user (user_id),
  KEY idx_generated_documents_type (document_type),
  CONSTRAINT fk_generated_documents_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_generated_documents_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NULL,
  request_id BIGINT UNSIGNED NULL,
  action VARCHAR(50) NOT NULL,
  meta_json JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_logs_user (user_id),
  KEY idx_audit_logs_request (request_id),
  KEY idx_audit_logs_action (action),
  CONSTRAINT fk_audit_logs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_audit_logs_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Session store table for express-mysql-session
CREATE TABLE IF NOT EXISTS sessions (
  session_id VARCHAR(128) NOT NULL,
  expires INT UNSIGNED NOT NULL,
  data MEDIUMTEXT NULL,
  PRIMARY KEY (session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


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

-- Capa (um quadro em JPEG) de cada vídeo enviado: painel, link do vídeo e relatório para o pastor.
CREATE TABLE IF NOT EXISTS request_video_covers (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
