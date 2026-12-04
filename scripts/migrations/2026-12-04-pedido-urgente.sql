-- Marcar pedido como URGENTE (vai para o topo da fila e ganha destaque no painel).
-- Seguro: só adiciona colunas que aceitam vazio.
ALTER TABLE requests
  ADD COLUMN urgent_at DATETIME NULL AFTER status,
  ADD COLUMN urgent_reason VARCHAR(255) NULL AFTER urgent_at,
  ADD COLUMN urgent_by INT UNSIGNED NULL AFTER urgent_reason,
  ADD KEY idx_requests_urgent (urgent_at);
