CREATE DATABASE IF NOT EXISTS editor_sop_local CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'editor_sop_app'@'localhost' IDENTIFIED BY 'ganti-kata-sandi-ini';
CREATE USER IF NOT EXISTS 'editor_sop_app'@'127.0.0.1' IDENTIFIED BY 'ganti-kata-sandi-ini';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES ON editor_sop_local.* TO 'editor_sop_app'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES ON editor_sop_local.* TO 'editor_sop_app'@'127.0.0.1';
