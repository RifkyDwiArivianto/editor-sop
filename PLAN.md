# Rencana Perbaikan & Spesifikasi Analisis — Editor SOP Visual

> **Catatan Konteks untuk Agen/Developer Pelaksana:**
> Dokumen ini bukan sekadar daftar tugas (*checklist*), melainkan **blueprint arsitektural dan hasil analisis menyeluruh** (Audit Standar SOP, Tata Letak Flowchart Portrait, UX, dan UI) dari aplikasi **Editor SOP Visual** (Next.js + TypeScript + Zod + Vitest + Playwright). Seluruh pekerjaan dipadatkan menjadi **2 Fase Eksekusi** berdasarkan batas domain keluaran dokumen (*Output Core*) dan antarmuka pengguna (*Workspace UX/UI*), dengan tetap menjaga kontrak tipe data, konstanta tata letak paginasi (`PAD`, `RUN_H`, `PROC_TITLE_H`, `LEGEND_H`), serta kelulusan seluruh suite pengujian yang sudah ada.

---

## 1. Ringkasan Eksekutif & Akar Masalah

Aplikasi sudah memiliki fondasi domain yang kuat (`src/domain/sop.ts` skema v3 dengan status siklus hidup dokumen, persetujuan 3 tingkat, riwayat revisi, distribusi, definisi, dokumen terkait, rekaman audit, dan titik kendali mutu). Namun, dari hasil audit dokumen dan tinjauan visual terhadap 13 tangkapan layar aplikasi, ditemukan empat kelompok masalah utama:

1. **Kesenjangan Format Surat SOP Resmi**: Tampilan cetak saat ini masih menyerupai lembar kerja bergaya poster modern, belum memenuhi struktur **Dokumen Terkendali (*Controlled Document*)** standar audit (ISO 9001 & instansi) yang memiliki tabel kop di setiap halaman, stempel status distribusi, urutan bab standar audit, dan lembar pengesahan 3 tingkat lengkap.
2. **Risiko Duplikasi & Pemborosan Halaman pada Flowchart**: Memaksakan *horizontal swimlane* melebar di kertas Portrait berisiko mengulang narasi kegiatan dua kali (di simbol diagram dan di tabel) atau menghabiskan banyak halaman kosong.
3. **Friksi Alur Penggunaan (UX)**: Tumpang tindih istilah tombol (`Berkas` vs `Draf` vs `Tetapkan versi` vs `Bagikan`), log audit yang mencatat setiap ketikan huruf (*keystroke*), tombol pengajuan nonaktif tanpa penjelasan bidang yang kurang, serta input waktu (SLA) langkah yang tersembunyi di dalam *accordion*.
4. **Inkonsistensi Visual (UI)**: Benturan dua warna aksen aktif (`#5b3fe0` indigo vs `#16213e` navy), pencampuran font Serif dan Sans pada header navigasi, form yang terlalu melebar (*over-stretched*) pada layar desktop, serta bug inisial avatar akun.

---

## 2. Analisis & Spesifikasi Dokumen SOP (Standar Audit)

### 2.1 Prinsip Dokumen Siap Audit (ISO 9001 & Tata Kelola Instansi)
Dalam audit nyata, auditor memeriksa **pengendalian dokumen (*document control*)** dan **keterlacakan bukti (*audit trail*)**.

* **Kop Terkendali Halaman Pertama**: Harus memuat tabel terstruktur berisi Logo/Monogram instansi, Nama Instansi & Unit Kerja, Judul SOP, kotak metadata (**Nomor Dokumen**, **Nomor Revisi**, **Halaman `X dari Y`**), serta stempel/lencana status distribusi (`TERKENDALI / BERLAKU`, `DRAF`, `DITINJAU`, atau `TIDAK BERLAKU`).
* **Running Header Halaman Lanjutan (Hal. 2 dst.)**: Mengganti teks tipis biasa dengan header kendali berbatas garis bawah tegas yang memuat: `NAMA INSTANSI — Judul SOP` di kiri, dan `No. Dokumen · Rev. XX · Efektif: Tanggal` di kanan.
* **Footer Pengendalian**: Mencantumkan klausul larangan penggandaan tanpa izin Pengendali Dokumen serta penanda `Halaman X dari Y`.
* **Urutan Bab Baku Standar Audit**:
  1. Tujuan (*Purpose*)
  2. Ruang Lingkup (*Scope*)
  3. Definisi dan Singkatan (*Definitions* — diletakkan di awal agar istilah tidak multitafsir sebelum masuk ke aturan)
  4. Dasar Hukum / Referensi Standar (*References*)
  5. Pelaksana & Kualifikasi (*Roles & Responsibilities*)
  6. Keterkaitan Antar Unit / SOP (*Relations*)
  7. Peralatan dan Perlengkapan (*Equipment*)
  8. Peringatan & Pengendalian Risiko (*Warnings / Risk Control* — diberi kotak penekanan khusus)
  9. Pencatatan & Rekaman Audit (*Quality Records* — tabel nama log, PIC, lokasi simpan, masa simpan)
  10. Dokumen & Formulir Terkait (*Related Forms* — tabel kode form & nama dokumen)
  11. Uraian Prosedur & Diagram Alir (*Procedure & Flowchart*)
* **Lembar Pengesahan 3 Tingkat**: Tabel 3 kolom sejajar (**Disiapkan / Disusun Oleh**, **Diperiksa / Diverifikasi Oleh**, **Disetujui / Disahkan Oleh**) yang otomatis menarik data dari `sop.approval` maupun cadangan `sop.meta.preparedByName` / `approvedByName`, lengkap dengan jabatan, cap verifikasi elektronik (tanggal & ID rekaman), dan tanggal pengesahan.

### 2.2 Solusi Flowchart Kertas Portrait Tanpa Duplikasi Prosedur
* **Larangan Penjelasan Ganda (*Single Source of Truth*)**: Di SOP sesungguhnya, uraian kegiatan tidak pernah ditulis dua kali. Jika teks pada diagram berbeda dengan teks pada tabel setelah revisi, auditor akan mencatatnya sebagai ketidaksesuaian (*non-conformity*).
* **Penerapan pada Kode (`sop.ts`, `FlowchartSvg.tsx`, `DocumentPreview.tsx`, `layout.ts`)**:
  * Kolom **Uraian Kegiatan** pada tabel prosedur wajib menampilkan `step.text` secara penuh beserta lencana **`KONTROL`** jika `step.controlPoint === true` dan kode formulir terkait (`step.relatedDocIds`).
  * Simbol di dalam **Flowchart** wajib hanya menampilkan `step.label` (maksimal 2–4 kata kunci + nomor langkah, misalnya `6.2 Verifikasi Berkas`) atau simbol alur vertikal murni yang sejajar dalam baris tabel prosedur, sehingga diagram tetap muat di kertas **A4 Portrait** tanpa memakan halaman berlebih.

---

## 3. Analisis & Spesifikasi Alur Penggunaan (UX)

### 3.1 Reduksi Kebingungan Navigasi & Penamaan Tombol
| Lokasi UI | Kondisi & Masalah Saat Ini | Keputusan Perbaikan UX |
| :--- | :--- | :--- |
| **Top Bar Kiri** (`EditorShell.tsx`) | Tombol `Berkas 1 v` diikuti teks statis `SOP tanpa judul`, mengulang judul yang sudah ada di sidebar kiri. | Ubah `Berkas` menjadi **`Semua SOP`**. Jadikan teks judul di *top bar* sebagai *breadcrumb* folder atau input *inline rename* yang bisa diklik langsung untuk mengubah judul SOP. |
| **Popover Versi Sidebar** (`DraftsPopover.tsx`) | Pil `Draf 1.0 v` berisi `+ Draf baru` dan `Tetapkan versi...` yang membingungkan pengguna awam (tertukar dengan buat SOP baru). | Ubah label tombol menjadi **`Duplikat Jadi Draf Baru`** dan **`Kunci & Ajukan Versi`**. |
| **Top Bar Kanan** (`EditorShell.tsx`) | Tombol utama ungu selalu `Cetak / simpan PDF` bahkan saat dokumen baru dibuat dan masih kosong. | Jadikan tombol utama **kontekstual**: tampilkan **`Pratinjau & Cetak`** saat pengguna berada di tab pengisian (*Identitas, Dasar, Prosedur, Pengesahan*), dan ubah menjadi **`Cetak / Simpan PDF`** saat berada di tab *Pratinjau dan cetak*. |
| **Tombol `Bagikan`** (`ShareDialog.tsx`) | Pengguna mengira tautan bisa dibagikan lintas perangkat, padahal penyimpanan bersifat lokal peramban. | Ganti nama tombol menjadi **`Tim & Akses`** dan bungkus catatan penyimpanan lokal di dalam modal dengan kotak info (*info banner*) yang jelas. |

### 3.2 Efisiensi Pengisian Form, Validasi, & Riwayat Audit
* **Log Audit Terkelompok (`src/store/docActions.ts` / `src/domain/audit.ts`)**:
  * *Masalah*: Pada tab *Audit* di sidebar, setiap ketikan satu huruf menciptakan baris log baru (`14.42.10`, `14.42.11`, `14.42.13`: *"istilah: 1 → 1 entri (isi diubah)"*).
  * *Solusi*: Terapkan *debounce* (jeda 3–5 detik atau pencatatan saat `onBlur` / perpindahan kolom) dan gabungkan perubahan beruntun pada bagian yang sama menjadi satu entri log yang ringkas dan mudah dibaca auditor.
* **Kartu Langkah Prosedur (`StepsPanel.tsx`)**:
  * *Masalah*: Pilihan **Pelaksana** dan input **Waktu (SLA)** tersembunyi di dalam *accordion* kartu langkah, sehingga pengguna sering lupa mengisinya sampai melihat galat di halaman pratinjau.
  * *Solusi*: Tampilkan *dropdown* **Pelaksana** dan input **Waktu (SLA)** secara langsung di baris header setiap kartu langkah (di sebelah nomor urut), sementara pengaturan lanjutan (kelengkapan, output, catatan, titik kontrol) tetap dibuka saat kartu diklik.
* **Halaman Pengesahan & Revisi (`ApprovalForm.tsx`)**:
  * *Masalah*: *Stepper* progres (`1 Draf → 2 Ditinjau → 3 Disetujui → 4 Terbit`) tersembunyi di tab ke-4 sidebar (*Status*), sedangkan tombol `Ajukan untuk ditinjau` mati tanpa menjelaskan bidang wajib mana yang kurang.
  * *Solusi*: Pindahkan *stepper* 4 tahap langsung ke bagian atas halaman *Pengesahan dan revisi*. Saat tombol `Ajukan untuk ditinjau` nonaktif, tampilkan daftar bidang wajib yang belum terisi beserta tombol lompat cepat ke kolom tersebut.
* **Validasi Bertingkat (`validate.ts`, `ValidationPanel.tsx`)**:
  * *Solusi*: Pisahkan secara tegas antara **Syarat Wajib Terbit** (memblokir tombol pengajuan/penerbitan) dan **Saran Kelengkapan Audit** (ditampilkan sebagai skor/progres kesiapan audit yang tidak mengganggu saat mengetik draf).

---

## 4. Analisis & Spesifikasi Desain Antarmuka (UI)

### 4.1 Penyatuan Sistem Warna & Tipografi (`globals.css`)
* **Satu Warna Aksen Aktif**: Seragamkan tombol segmen aktif pada panel kanan pratinjau (`.dv-seg button[aria-pressed="true"]`) dari biru dongker (`#16213e`) ke warna aksen utama aplikasi (`#5b3fe0` / `var(--color-action)`), sehingga seluruh kontrol aktif di aplikasi memiliki bahasa visual yang konsisten.
* **Konsistensi Tipografi**: Gunakan font Sans-serif (`Instrument Sans`) secara konsisten pada seluruh bilah navigasi dan *top bar* (termasuk teks judul SOP di *top bar*), sementara font Serif (`Newsreader`) dikhususkan untuk judul utama di dalam kertas dokumen SOP.

### 4.2 Proporsi Layout & Keterbacaan Form
* **Pembatasan Lebar Kontainer Form**: Pada halaman *Dasar SOP* (`BasisForm.tsx`) dan *Pengesahan dan revisi* (`ApprovalForm.tsx`), batasi lebar maksimum area isian (`max-width: 760px`) agar panjang baris *textarea* nyaman dibaca pada layar monitor lebar (selaras dengan proporsi halaman *Identitas SOP*).
* **Perbaikan Grid Daftar Distribusi (`ApprovalForm.tsx`)**: Sejajarkan input `Unit / jabatan`, pilihan media (`Elektronik` / `Cetak`), dan tombol `Tambah` menjadi satu baris horizontal (`flex` / `grid`) tepat di bawah judul *Daftar distribusi*, menggantikan layout saat ini yang mendorong input jauh ke sisi kanan sendirian.

### 4.3 Kontras Komponen, Sidebar, & Pratinjau Kertas
* **Kontras Tombol Nonaktif (`disabled`)**: Ubah tampilan tombol nonaktif seperti `Ajukan untuk ditinjau` dari ungu pudar berteks putih menjadi abu-abu netral berkontras tinggi (`background: #e2e8f0; color: #475569; border-color: #cbd5e1`).
* **Estetika Penanda Kosong di Pratinjau (`.sop-miss`)**: Ubah pil kuning solid (`▲ Wajib diisi`) di dalam kertas dokumen pratinjau menjadi teks placeholder abu-abu elegan dengan garis bawah putus-putus (*dashed*) dan ikon kecil saat *hover*, agar estetika surat resmi tetap bersih namun tetap interaktif saat diklik.
* **Penyelarasan Kartu `Pratinjau kop` (`MetaForm.tsx`)**: Sesuaikan tampilan kartu pratinjau mini di sebelah kanan halaman *Identitas SOP* agar mencerminkan struktur tabel kop resmi yang dipakai pada halaman pratinjau cetak.
* **Pengurangan Kebisingan Visual Sidebar (`EditorSidebar.tsx`)**:
  * Ganti ikon segitiga peringatan kuning (`⚠`) yang memenuhi menu navigasi sidebar saat draf baru dibuka menjadi titik indikator halus (`6px`), dan tampilkan daftar peringatan penuh hanya pada panel *Pemeriksaan kelengkapan*.
  * Tambahkan *ring* pembatas (`box-shadow: 0 0 0 2px var(--sb)`) pada lencana notifikasi ungu di sudut ikon tab *Struktur* agar kontras terhadap latar gelap sidebar.
* **Affordance Kartu Langkah & Node Flowchart (`StepsPanel.tsx`, `FlowchartSvg.tsx`)**:
  * Tambahkan ikon panah buka-tutup (`▾`) dan efek *hover* latar pada setiap kartu langkah agar pengguna langsung mengenali bahwa kartu dapat diklik untuk membuka detail.
  * Perhalus bobot visual simbol terminator (`Mulai` / `Selesai`) pada *flowchart* (dengan warna isi lembut atau garis tepi tegas) agar tidak terlalu berat dibanding node proses putih di bawahnya.
* **Perbaikan Bug Inisial Avatar (`EditorSidebar.tsx`)**: Samakan fungsi generator inisial avatar di pojok kiri bawah sidebar dengan header kanan atas dan log audit (menggunakan inisial nama akun aktif, misal `Bambang Prasetyo` $\rightarrow$ **`BP`**, bukan `N`).

---

## 5. Rencana Implementasi 2 Fase & Guardrails Teknis

### Guardrails (Wajib Dipatuhi Saat Eksekusi Kode)
1. **Jangan Mengubah Konstanta Tata Letak Kritis**: Pertahankan nilai dan ekspor `PAD`, `RUN_H` (`src/domain/docView.ts`), serta `PROC_TITLE_H` dan `LEGEND_H` (`src/features/preview/DocPages.tsx`) karena digunakan oleh kalkulasi pemotongan halaman otomatis (`src/domain/paginate.ts`).
2. **Kompatibilitas Skema Data**: Pertahankan `SCHEMA_VERSION = 3` di `src/domain/sop.ts` agar seluruh file template JSON (`src/templates/*.json`) dan data tersimpan di `localStorage` pengguna tetap valid tanpa migrasi ulang.
3. **Verifikasi Otomatis**: Setelah setiap fase selesai, jalankan `npm test` (Vitest) dan pastikan tes E2E Playwright (`e2e/sop.spec.ts`, `e2e/aksesibilitas.spec.ts`, `e2e/mockup-fitur.spec.ts`) tetap lulus, terutama selektor tombol dan label aksesibilitas (`aria-label`).

---

### Fase 1 — Dokumen SOP Standar Audit & Flowchart Portrait (*Output Core*)
*Tujuan: Memastikan seluruh keluaran dokumen (pratinjau layar maupun cetak PDF) memenuhi kaidah surat SOP resmi standar ISO 9001, bebas duplikasi narasi, dan ringkas di kertas A4 Portrait.*

* [ ] **1.1 Kop Terkendali, Urutan Bab Audit, & Pengesahan 3 Tingkat**
  * **File**: `src/features/preview/DocPages.tsx`, `src/app/globals.css`, `src/features/meta/MetaForm.tsx`
  * **Detail**:
    * Terapkan tabel kop resmi berlogo/monogram, nomor dokumen, revisi, dan stempel status (`TERKENDALI` / `DRAF`) pada `CoverPage` serta *running header* berbatas garis tegas pada `RunHead`.
    * Susun urutan 10 bagian baku SOP audit di `basisSections()` (menempatkan Definisi di urutan awal dan memberi kotak penekanan khusus pada bagian Peringatan).
    * Lengkapi tabel `Approvals` 3 tingkat (*Disiapkan*, *Diperiksa*, *Disetujui*) dengan cadangan `meta.preparedByName` / `approvedByName` serta cap tanggal verifikasi elektronik.
    * Tambahkan aturan `@page { size: auto; margin: 0; }` pada `@media print` di `globals.css` dan selaraskan kartu *Pratinjau kop* di `MetaForm.tsx`.
* [ ] **1.2 Flowchart Portrait Tanpa Duplikasi Uraian**
  * **File**: `src/features/preview/DocumentPreview.tsx`, `src/features/flowchart/FlowchartSvg.tsx`, `src/domain/layout.ts`
  * **Detail**:
    * Pastikan tabel prosedur menampilkan `step.text` lengkap beserta badge `KONTROL` dan kode `relatedDocIds`, sementara simbol di `FlowchartSvg` hanya merender `step.label` (kata kunci ringkas) atau menyatu sejajar dalam kolom *swimlane* vertikal di kertas A4 Portrait.
    * Perhalus bobot visual simbol terminator (`Mulai` / `Selesai`) pada `FlowchartSvg.tsx`.
* [ ] **1.3 Validasi Kesiapan Audit & Contoh Template SOP Resmi**
  * **File**: `src/domain/validate.ts`, `src/features/preview/ValidationPanel.tsx`, `src/templates/`
  * **Detail**:
    * Pisahkan kategori galat wajib terbit dengan peringatan kelengkapan audit pada `validate.ts`.
    * Tambahkan contoh template SOP berstandar audit ISO 9001 (misal: *Penanganan Ketidaksesuaian Produk & CAPA*) ke dalam `src/templates/index.ts`.
* [ ] **1.4 Gerbang Verifikasi Fase 1**
  * Jalankan `npx vitest run src/features/preview/render.test.ts src/domain/layout.test.ts src/domain/paginate.test.ts src/domain/validate.test.ts src/templates/templates.test.ts` dan pastikan seluruh tes lulus.

---

### Fase 2 — Penyederhanaan Alur Kerja (UX) & Konsistensi Visual (UI)
*Tujuan: Merapikan navigasi, kejelasan label tombol, ergonomika form pengisian, log audit, dan konsistensi visual di seluruh layar editor.*

* [ ] **2.1 Penyelarasan Top Bar, Sidebar, & Perbaikan Bug Avatar**
  * **File**: `src/features/editor/EditorShell.tsx`, `src/features/editor/EditorSidebar.tsx`, `src/features/editor/popovers/DraftsPopover.tsx`, `src/features/editor/popovers/ShareDialog.tsx`
  * **Detail**:
    * Perbarui label tombol: `Berkas` $\rightarrow$ **`Semua SOP`**, `+ Draf baru` $\rightarrow$ **`Duplikat Jadi Draf Baru`**, `Tetapkan versi...` $\rightarrow$ **`Kunci & Ajukan Versi`**, dan `Bagikan` $\rightarrow$ **`Tim & Akses`** (dilengkapi *info banner* penyimpanan lokal).
    * Jadikan tombol utama di pojok kanan atas *top bar* kontekstual (`Pratinjau & Cetak` di tab editor $\rightarrow$ `Cetak / Simpan PDF` di tab pratinjau), dan ubah judul di *top bar* menjadi *breadcrumb* / *inline rename* berfont Sans-serif.
    * Ganti ikon segitiga peringatan kuning pada menu sidebar menjadi titik indikator halus, tambahkan *ring* kontras pada lencana tab *Struktur*, dan perbaiki generator inisial avatar akun di pojok kiri bawah (`BP`).
* [ ] **2.2 Debounce Log Audit & Alur Halaman Pengesahan**
  * **File**: `src/store/docActions.ts`, `src/features/meta/ApprovalForm.tsx`
  * **Detail**:
    * Tambahkan pengelompokan / *debounce* pada pencatatan riwayat audit agar tidak menciptakan entri baru untuk setiap huruf ketikan.
    * Pindahkan *stepper* progres 4 tahap (*Draf $\rightarrow$ Ditinjau $\rightarrow$ Disetujui $\rightarrow$ Terbit*) ke bagian atas `ApprovalForm.tsx`, tampilkan daftar bidang wajib yang kurang saat tombol pengajuan nonaktif, dan rapikan form `Daftar distribusi` menjadi satu baris horizontal.
* [ ] **2.3 Ergonomika Kartu Langkah & Penyatuan Sistem UI (`globals.css`)**
  * **File**: `src/features/steps/StepsPanel.tsx`, `src/features/meta/BasisForm.tsx`, `src/app/globals.css`
  * **Detail**:
    * Tampilkan *dropdown* **Pelaksana** dan input **Waktu (SLA)** langsung di header setiap kartu langkah pada `StepsPanel.tsx`, serta tambahkan ikon buka-tutup (`▾`) dan efek *hover* kartu.
    * Batasi lebar form (`max-width: 760px`) di `BasisForm.tsx` dan `ApprovalForm.tsx`.
    * Seragamkan warna aksen aktif `.dv-seg` ke `#5b3fe0`, tingkatkan kontras tombol `disabled` (`#e2e8f0` / `#475569`), dan perhalus gaya `.sop-miss` di pratinjau kertas.
* [ ] **2.4 Gerbang Verifikasi Fase 2**
  * Jalankan seluruh unit test (`npm test`) dan pengujian E2E Playwright (`npx playwright test e2e/sop.spec.ts e2e/aksesibilitas.spec.ts e2e/mockup-fitur.spec.ts`) untuk memastikan tidak ada regresi fungsi maupun aksesibilitas.