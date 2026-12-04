-- Execute uma vez no banco existente. Preserva dados e notas internas.
ALTER TABLE requests
 ADD COLUMN public_technical_note TEXT NULL AFTER church_needs,
 ADD COLUMN planning_year SMALLINT UNSIGNED NULL AFTER public_technical_note,
 ADD COLUMN planning_semester TINYINT UNSIGNED NULL AFTER planning_year,
 ADD KEY idx_requests_planning (planning_year, planning_semester);
