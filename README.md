# Editor SOP Visual

Aplikasi web (Next.js App Router + TypeScript + Tailwind) untuk menyusun SOP langkah demi langkah, menghasilkan flowchart swimlane dan dokumen A4 siap cetak. Login dan data tersimpan di MySQL (Laragon).

## Setup database (sekali)
1. Nyalakan MySQL di Laragon, lalu jalankan `database/setup.sql` (ganti kata sandinya dulu).
2. Salin `.env.example` menjadi `.env.local`, isi `DB_PASSWORD` dan `SESSION_SECRET`.
3. `npm install`, lalu `npm run admin:buat`. Tabel dibuat otomatis.

Batasan: hak akses dokumen baru disaring di browser. Jangan dipakai untuk data sensitif sebelum server ikut memeriksanya.

## Menjalankan
    npm install
    npm run dev          # http://localhost:3000
    npm test             # Vitest (domain, template)
    npm run e2e          # Playwright (butuh Chromium; atau set CHROMIUM_PATH)
    npm run typecheck && npm run lint && npm run build

Mode pengembangan memakai `.next-dev`, terpisah dari `.next` untuk build produksi agar keduanya dapat berjalan bersamaan.

## Struktur
- `src/domain` — logika murni tanpa React: `sop.ts` (tipe + skema Zod), `ops.ts`, `layout.ts`, `paginate.ts`, `migrate.ts`, `validate.ts`
- `src/templates` — template sektor (JSON) dan registrinya
- `e2e` — tes Playwright
- `KEPUTUSAN.md` — butir yang menunggu keputusan
- `src/store` — Zustand + zundo (undo/redo), simpan ke IndexedDB
- `src/features` — login simulasi, lima bagian editor, prosedur, flowchart (SVG), preview A4, dan panel persetujuan

## Cakupan
Langkah 1–8 dari `SPEK_BIDANG.md` (model data, login simulasi, bidang identitas, persetujuan, versi, Bagikan, dokumen cetak). Belum: langkah 9–10 dan Export Word. Uji dengan pengguna nyata: lihat `UJI_PENGGUNA.md`.

Pemeriksaan sebelum menyerahkan perubahan: `npx tsc --noEmit`, `npx vitest run`, `npx eslint src`, `npx next build` (semuanya harus bersih).
