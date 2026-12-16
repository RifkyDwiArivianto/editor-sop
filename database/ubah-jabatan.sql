-- Jalankan sekali bila sudah ada akun dengan jabatan lama. Id peran tidak berubah.
-- Sesi yang sedang terbuka perlu dimuat ulang. Admin tidak diubah.
UPDATE users SET title = REPLACE(title, 'Staf ', 'SPV ') WHERE role = 'staf' AND is_admin = FALSE;
UPDATE users SET title = REPLACE(title, 'Kepala Bagian ', 'Manager ') WHERE role = 'kepala-bagian' AND is_admin = FALSE;
UPDATE users SET title = 'Direktur' WHERE role = 'kepala-divisi' AND is_admin = FALSE;
