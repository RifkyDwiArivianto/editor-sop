# Uji integrasi API

Menjalankan alur nyata (login, Keluar, persetujuan, penomoran, kelola akun) terhadap MySQL/MariaDB dan server Next sungguhan.
Tidak ikut `npm test`; jalankan hanya pada database **uji** (tes ini mengubah data, mis. menonaktifkan akun demo).

1. Database kosong + user aplikasi (`database/setup.sql`), `.env.local` terisi.
2. `node scripts/seed-demo.mjs`
3. Satu akun admin uji: email `admin@uji.id`, kata sandi `AdminUji-2026-xyz!!` (hash scrypt seperti `scripts/bootstrap-admin.mjs`; `is_admin = TRUE`, `role = 'kepala-divisi'`).
4. `npm run build && npx next start -p 3100`
5. `npm run test:integration` (alamat lain: `ITEST_BASE_URL=http://localhost:PORT`)
