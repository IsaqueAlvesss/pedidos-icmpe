-- O que a igreja precisa (ex.: "2 caixas ativas de 15 e 1 mesa de 12 canais").
-- Seguro: só adiciona uma coluna que aceita vazio.
ALTER TABLE requests ADD COLUMN church_needs TEXT NULL AFTER description;
