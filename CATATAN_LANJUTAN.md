# Catatan lanjutan (diperbarui 16 Des 2026)

## Sudah ada
- Login, akun, SOP, folder, preferensi di MySQL Laragon (lihat README).
- Form akun: departemen → jabatan; peran otomatis.
- Dokumen lengkap selalu tampil di samping form (layar ≥1280px), tanpa tombol sembunyikan. Di bawah 1280px lewat tab "Pratinjau & Cetak".
- Tata letak form mengikuti lebar kolom form (container query `@min-[…px]`), bukan lebar layar. Jangan pakai `sm:`/`md:`/`lg:`/`xl:` di dalam form.

## Belum dikerjakan (urutan saran)
1. Hak akses diperiksa di server (sekarang baru di browser).
2. Data dipecah per dokumen (sekarang satu JSON).
3. Perbarui tes e2e yang masih memakai login simulasi.
4. Export Word, deploy dengan akun demo, uji ke 2–3 pengguna.

## Catatan
- Belum dilakukan audit bug menyeluruh.
- Pertahankan sidebar yang ada. Edit langsung di kertas masih ide, belum diputuskan.

## Perbaikan hasil audit (14 Des 2026)
- Ketikan hilang saat pindah SOP, audit perubahan pertama, alamat salah membuat SOP, folder "SOP baru", konflik komentar, akses dicabut mengunci halaman awal, versi ganda, pemulihan versi mengganti pemilik, status "Terbit" untuk pembaca: selesai.
- Hak akses server: `src/server/workspaceAccess.ts` (siapa) + `src/server/lifecycle.ts` (perubahan apa).
- Ajukan/tarik/setujui/tolak kini hanya lewat `POST /api/approval`. PUT workspace tidak bisa mengubah status, cap persetujuan, riwayat terbit, atau membuat audit persetujuan.
- "Pakai template" selalu menghasilkan Draf.
- Alur penuh diuji di browser dengan MariaDB (belum di Laragon).

## Peran (15 Des 2026)
- SPV → Manager → Direktur. SOP buatan Manager langsung ke Direktur. QA bukan tahap wajib.
- Id database tetap: staf=SPV, kepala-bagian=Manager, kepala-divisi=Direktur. Akun lama: jalankan `database/ubah-jabatan.sql`.
- Direktur dan admin tidak membuat SOP; tanpa SOP yang bisa dibuka mereka mendapat `NoSopScreen`.
- Template sudah memakai jabatan baru dan tidak membawa riwayat revisi contoh.
- Deteksi tumpang tindih: `src/server/conflicts.ts` + `GET /api/conflicts` + `ConflictCheck.tsx` di panel Pengesahan. Hanya Manager, Direktur, admin. Kemiripan judul, tujuan/ruang lingkup, langkah; rujukan nomor SOP di kolom Keterkaitan dicek. Ambang kemiripan (0,5 / 0,3 / 0,35) belum diuji pada data nyata, perlu disetel.

## Belum
1. Nomor SOP bisa dibuat kembar lewat API.
2. Judul draf yang sedang disusun masih ikut terkirim ke pembaca versi terbit.
3. Admin kini hanya-baca atas semua SOP + kelola sistem, bukan pemeriksa/pengesah. Wajib ada akun Kepala Divisi non-admin agar SOP bisa disahkan. (Koreksi 16 Des: admin tidak lagi bisa membuat SOP, `canCreateSop` menolak dan server menjawab 403.)
4. `doc.history` (riwayat tampilan, bukan audit) masih diisi klien.
5. SOP lama yang terlanjur "Terbit" tanpa persetujuan (dari template) tidak diubah otomatis.
6. Tes e2e masih memakai login simulasi.
7. `.env.local` jangan ikut di zip.

## Profil sendiri (15 Des 2026)
- Tab Akun di Pengaturan punya "Profil saya" (nama lewat `PATCH /api/accounts/me`; jabatan sejak 16 Des hanya admin, lihat bagian Hak admin).
- Dokumen yang sudah disahkan tetap memuat nama/jabatan saat pengesahan (disalin ke dokumen).

## Catatan 16 Des 2026 (kondisi, sisa pekerjaan, rencana)
Penanda: **[aktual]** sudah ada di kode dan lulus tes yang dijalankan, **[dikonfirmasi]** diputuskan pengguna, **[rencana]** usulan belum dikerjakan, **[belum terverifikasi]** perlu dicek di browser atau data nyata.

### Kondisi sekarang
- [aktual] Profil sendiri: tab Akun punya "Profil saya" (nama saja sejak sesi lanjutan 16 Des; jabatan hanya admin). Dokumen yang sudah disahkan tetap memuat nama dan jabatan saat pengesahan (snapshot).
- [aktual] Cetak: pembungkus layar tidak menambah tinggi saat cetak dan tinggi halaman cetak dikurangi 1 px (`globals.css`, `EditorShell.tsx`). [dikonfirmasi] halaman kosong di ujung PDF hilang (sekarang 4 halaman).
- [aktual] Legenda dicadangkan hanya di halaman terakhir lewat `paginateWithLegend` (`paginate.ts`, 3 tes baru).
- [aktual] Kolom Waktu lanskap 54 -> 68 px (`docView.ts`). Tabel identitas ditambah baris "Jumlah Halaman" (6 kiri, 6 kanan).
- [aktual] Template surat masuk: "Kadiv" diganti "Direktur".
- [aktual] Validasi: 215 tes Vitest lulus, typecheck dan lint bersih. E2E dan build belum dijalankan (tanpa database/browser aplikasi).
- [belum terverifikasi] Langkah 10 ikut halaman 3 (hitungan: kurang sekitar 17 px, mungkin masih 4 halaman), kata di kolom Waktu tidak terpotong, tabel identitas seimbang.

### Dikerjakan setelah catatan pertama (16 Des 2026)
- [aktual] Alamat kop: tiap bagian (alamat, telepon, email) tidak dipecah di tengah; baris baru hanya di antar-bagian, tanda "·" tetap di ujung baris sebelumnya (`DocPages.tsx`). [belum terverifikasi] tampilan di PDF.
- [aktual] Seed demo: pengesah dipilih dari akun Direktur (kepala-divisi non-admin); admin hanya cadangan bila tidak ada Direktur. Jabatan bawaan akun Bambang yang dibuat seed: "Direktur" (`scripts/seed-demo.mjs`). Jalankan ulang seed agar lembar pengesahan demo berubah. Belum dijalankan terhadap database.
- Flowchart di editor: teks simbol tetap dipotong "…" pada tinggi simbol tetap (mode editor, `FlowchartSvg.tsx`). Keputusan saya, belum dikonfirmasi pengguna: dibiarkan, karena kanvas editor sengaja ringkas, teks lengkap ada di tooltip simbol dan daftar langkah; dokumen cetak sudah tidak memotong (tinggi simbol mengikuti teks).

### Tanda tangan digital (16 Des 2026)
Keputusan [dikonfirmasi pengguna]: digambar langsung di aplikasi; menggantikan stempel hijau "Terverifikasi Elektronik" (tanpa teks tambahan, karena tanggal sudah ada di bawah garis); wajib dibuat sebelum memeriksa atau mengesahkan.
Kondisi [aktual, 223 tes lulus, typecheck dan lint bersih]:
- Kolom `users.signature` (MEDIUMTEXT, otomatis ditambahkan oleh `ensureSchema`). Berisi PNG data URL, maksimal 60.000 karakter; divalidasi server (`domain/signature.ts`: hanya PNG base64).
- API `GET/PUT/DELETE /api/accounts/me/signature`: hanya pemilik akun. Daftar akun hanya memuat `hasSignature`, bukan gambarnya.
- Saat memeriksa atau mengesahkan, server menyalin gambar ke `reviewedStamp.signature` atau `approvedStamp.signature` (snapshot di dokumen; mengganti tanda tangan kemudian tidak mengubah dokumen lama). Klien tidak mengirim gambarnya; `lifecycle.ts` menolak cap atau `ownerSignature` yang disisipkan lewat PUT workspace.
- Aksi `approve` ditolak 422 bila akun belum punya tanda tangan; `reject` tidak memerlukannya. Tombol setujui di UI dinonaktifkan dengan petunjuk dan tombol ke Pengaturan.
- Pembuat tanda tangan: `popovers/SignaturePad.tsx` di Pengaturan > Akun (mouse, pena, atau jari; dipangkas ke goresan).
- Lembar pengesahan: gambar tampil bila ada; stempel teks hijau lama tetap tampil sebagai cadangan untuk dokumen lama atau cap tanpa gambar.
Keputusan saya [belum dikonfirmasi]: kotak penyusun memakai `approval.ownerSignature` bila penyusun punya tanda tangan saat mengajukan, tetapi tidak diwajibkan (mewajibkan akan memblokir SPV mengajukan SOP). Tanpa tanda tangan kotak itu tetap memakai stempel teks.
[belum terverifikasi]: menggambar dan tampilan di browser dan PDF, migrasi kolom pada database nyata, e2e. SOP demo hasil seed belum bertanda tangan, jadi lembar pengesahannya tetap memakai stempel teks sampai Direktur dan Manager demo membuat tanda tangan dan SOP baru diproses.
Catatan ukuran: gambar ikut tersimpan di JSON workspace per cap (sekitar 5 sampai 15 KB tiap gambar); pantau bila dokumen dan versi sangat banyak.

### Pemeriksa dan pengesah otomatis (16 Des 2026)
- [aktual, 223 tes lulus] Blok pengesahan (`ApprovalForm.tsx`): bila hanya ada satu kandidat, orangnya ditetapkan otomatis dan tampil sebagai kartu "otomatis" tanpa dropdown. Pemeriksa = satu-satunya Manager di departemen penyusun; pengesah = satu-satunya Direktur. Dropdown tetap muncul bila kandidatnya lebih dari satu. Nama dan jabatan di draf disamakan dengan data akun terbaru.
- [belum terverifikasi] Penetapan otomatis berjalan saat tab Pengesahan dibuka (draf, bukan hanya-baca). Sebelum tab itu dibuka, daftar masalah di sidebar masih bisa menyebut pemeriksa atau pengesah belum dipilih. Dipindahkan ke EditorShell bila itu mengganggu.
- Jabatan lama ("Kepala Bagian Keuangan") yang masih tampil berasal dari tabel `users` di database, bukan dari kode. Perbaiki dengan menjalankan `database/ubah-jabatan.sql` sekali.

### Alur persetujuan: penolakan terlihat di penyusun, catatan keputusan (16 Des 2026)
- Penyimpanan [aktual, dicek di kode]: seluruh SOP semua pengguna ada di MySQL, tabel `workspace_state`, satu baris (`singleton_id = 1`), kolom `workspace_json` (LONGTEXT) dengan penghitung `revision`. Tabel `users` hanya akun. Tidak ada tabel per SOP.
- Penyebab penolakan tidak terlihat di penyusun [aktual]: editor memuat workspace sekali saat dokumen dibuka dan tidak menarik pembaruan, jadi tab penyusun tetap menampilkan status lama sampai dimuat ulang. Alasan penolakan sendiri sudah tersimpan di `approval.rejection` dan tampil di tab Pengesahan serta sidebar.
- Perbaikan [aktual, 225 tes lulus]: editor menarik perubahan orang lain tiap 15 detik dan saat tab aktif lagi (`useEditorDoc.ts`, `dataAccess.pullRemote`, `GET /api/workspace?since=`). Dilewati saat ada suntingan yang belum tersimpan atau aksi persetujuan berjalan; hasil digabung dengan `mergeWorkspace` yang sama dengan penyimpanan.
- Catatan keputusan [aktual]: kolom catatan kini berlaku juga saat setuju (opsional). Disimpan di `reviewedStamp.note` atau `approvedStamp.note`, dicatat di jejak audit, dan tampil di tab Pengesahan. Wajib hanya saat menolak.
- [belum terverifikasi]: penarikan berkala di browser dengan dua akun sekaligus; kemungkinan masih ada jeda sampai 15 detik. Catatan setuju belum ditampilkan di lembar pengesahan cetak (sengaja, agar lembar tidak ramai).

### Riwayat keputusan per orang (16 Des 2026)
- [dikonfirmasi pengguna] Alur penolakan dan pengajuan ulang sudah dicoba: SPV menerima SOP kembali dan bisa mengajukan lagi. Keterangan kecil di bawah judul sidebar dihapus.
- [dikonfirmasi pengguna, permintaan] Demi penelusuran, catatan keputusan muncul di tombol "Riwayat" di ujung kanan kartu orang yang bersangkutan (penyusun, pemeriksa, pengesah) pada Blok pengesahan.
- [aktual, 225 tes lulus] Entri audit punya field opsional `note` (alasan penolakan, catatan setuju). Tombol "Riwayat (n)" membuka daftar pengajuan, penarikan, persetujuan, penolakan orang itu pada dokumen ini, terbaru di atas, dengan catatannya. Entri lama tanpa `note` memakai teks alasan di `detail` untuk penolakan. Tombol hanya tampil bila orang itu punya riwayat.
- [dikonfirmasi pengguna] Bar merah "Ditolak oleh ..." di bawah blok pengesahan dihapus; alasan penolakan hanya lewat Riwayat. Keterangan di bawah judul sidebar dihapus untuk semua kondisi.
- [aktual] `ApprovalForm.test.ts` (3 tes) memastikan tombol Riwayat muncul hanya di kartu orang yang punya entri dan tidak ada bar merah.
- [belum terverifikasi] Tampilan di browser; nama kelas warna catatan (`bg-action-soft`).

### Pemicu audit (hasil telusur kode, 16 Des 2026) [aktual]
Dicatat server (tidak bisa dipalsukan klien; klien tidak boleh menulis jenis ini): submitted, approved (tahap pemeriksa), rejected, withdrawn, published, obsolete.
Dicatat klien atas nama pengguna sendiri: created, field-changed (bidang identitas, dasar SOP, daftar langkah/pelaksana/dokumen terkait/definisi/distribusi, tampilan; dikelompokkan setelah 4 detik berhenti mengetik; isi daftar hanya jumlahnya, bukan teks), version-created, version-restored, draft-created, draft-deleted, shared, share-changed, share-revoked, imported, printed (hanya tombol Cetak aplikasi, bukan Ctrl+P), exported (JSON). Sistem: number-assigned.
Belum dicatat (celah, belum diputuskan): penghapusan SOP oleh admin (tidak ada jenis "deleted"); pemilihan pemeriksa/pengesah dan uraian perubahan; isi teks yang berubah pada langkah; komentar; login/keluar; ganti nama, jabatan, tanda tangan; pembuatan akun; pindah folder. Jenis printed/exported/field-changed dilaporkan klien, jadi bukan bukti yang tidak bisa dihindari.
Baris hijau "Disetujui ... · tanggal" di kartu Blok pengesahan dihapus karena sudah ada di Riwayat kartu [dikonfirmasi pengguna].

### Belum dikerjakan
- Penomoran kode formulir (penomoran SOP sudah ada lewat `numberPattern`).
- Tes untuk `PATCH /api/accounts/me` (tes server butuh database).
- QR Code verifikasi, watermark berdasarkan peran pencetak, KPI/sanksi/backup di isi SOP: sengaja ditunda [dikonfirmasi], alasannya ada di catatan sebelumnya.

### Pemeriksaan kemiripan SOP (Deteksi Bentrok): hasil diskusi dengan AI lain
Kondisi kode [aktual, dicek ke `src/server/conflicts.ts` dan `ConflictCheck.tsx`]:
- Pembanding hanya SOP berstatus terbit, lintas departemen; maksimal 5 hasil; tidak memblokir pengesahan.
- Kemiripan memakai Jaccard atas kumpulan kata yang digabung per bagian: judul, tujuan+ruang lingkup, seluruh langkah. Ambang tetap di kode (judul 0,5; lingkup 0,3; langkah 0,35), belum dikalibrasi dengan data nyata.
- Alasan yang ditampilkan hanya kalimat umum ("Judul mirip", "Langkah kerja banyak yang sama"); tidak menunjuk bagian atau langkah mana. Skor dihitung tetapi tidak jelas ditampilkan.
- Teks hasil kosong "Tidak ada SOP terbit yang mirip, dan rujukan antar-SOP aman" terlalu meyakinkan.
- Pemeriksaan rujukan nomor SOP (ada atau tidak, masih terbit) sudah jelas manfaatnya.

Masalah yang diangkat pengguna: pengesah tidak bisa menindaklanjuti kemiripan karena tidak tahu bagian mana yang mirip. AI lain setuju dan mengusulkan [rencana, belum disetujui dan belum dikerjakan]:
1. Bandingkan per bagian, bukan digabung: judul dengan judul, tujuan dengan tujuan, ruang lingkup dengan ruang lingkup, tiap langkah dengan tiap langkah. Pelaksana dan dasar hukum sama ditampilkan sebagai penguat.
2. Setiap hasil menyimpan asal bagian (mis. "Langkah 2 SOP ini mirip Langkah 3 SOP pembanding") dan menampilkan kutipan kedua sisi berdampingan. Tanpa bukti bagian, jangan tampilkan peringatan.
3. Tiga kategori hasil: berpotensi duplikasi, proses berkaitan, tidak ditemukan indikasi. Ganti teks kosong menjadi: "Tidak ditemukan indikasi kemiripan berdasarkan pemeriksaan otomatis. Pemeriksaan ini tidak menjamin seluruh proses bebas dari tumpang tindih."
4. Pengesah mencatat hasil tinjauan dengan satu tindakan sederhana: Tidak tumpang tindih / Perlu koordinasi / Perlu perbaikan (tanpa formulir alasan wajib). "Perlu perbaikan" memakai mekanisme revisi yang sudah ada; pengesah tidak mengubah SOP lain karena punya pemilik dan alur sendiri.
5. Tidak menjadi syarat pengesahan; tidak menambah input baru bagi pengguna.
Catatan: Jaccard tidak menangkap makna, jadi dua SOP berbeda dengan kata sama bisa terlihat mirip, dan SOP sama dengan istilah beda bisa terlewat. Kutipan bagian membuat pengesah bisa menilai sendiri. Ubah skema hasil `conflicts.ts` (API contract) = periksa semua pemakai, tes `conflicts.test.ts`, dan tampilan `ConflictCheck.tsx`.

### Metode skor kemiripan: tambahan dari diskusi AI kedua (semua [rencana], belum dikerjakan)
Dipakai:
- Pecah SOP per bagian (identitas, tujuan, ruang lingkup, definisi, tiap langkah, pelaksana, lampiran); bandingkan hanya bagian yang setara.
- Tahap 1: per bagian + TF-IDF (cosine) + kutipan kedua sisi dengan nama bagian dan nomor langkah. TF-IDF menurunkan bobot istilah yang ada di hampir semua SOP, jadi menjawab kata umum seperti "mencatat" dan "memeriksa". Bisa dibuat murni di TypeScript tanpa dependency baru.
- Pemilihan kutipan: pasangan kalimat/langkah dengan skor tertinggi (n-gram alignment dipakai untuk memilih kutipan, bukan menentukan kategori akhir).
- Simpan skor per bagian secara terpisah (jangan digabung jadi satu angka) supaya pengesah tahu bagian mana yang menyebabkan kemiripan.
- Ambang bertingkat, bukan satu angka. Angka contoh dari AI: di atas 0,85 "mirip kuat", 0,65 sampai 0,85 "perlu tinjauan", di bawah 0,65 "tidak signifikan". Angka itu hanya contoh dan **harus dikalibrasi** dengan pasangan SOP nyata; jangan dipakai apa adanya.
- Set uji kecil di `conflicts.test.ts`: pasangan mirip, parafrase, dan tidak mirip; ukur precision dan recall per kategori. Cakup juga tabel, penomoran langkah, dan istilah umum yang muncul di semua SOP.
- Teks hasil kosong menyebut bagian yang diperiksa, mis. "Tidak ditemukan kemiripan di atas ambang pada bagian prosedur" (bukan "aman").

Ditunda atau belum diputuskan:
- Embeddings (untuk parafrase): ditunda. Butuh model atau layanan eksternal, sedangkan proyek ini menghindari dependency baru tanpa kebutuhan jelas. Pertimbangkan setelah tahap 1 terkalibrasi dan terbukti ada parafrase yang terlewat.
- Pilihan tinjauan pengesah ada dua versi dari dua diskusi: (a) Tidak tumpang tindih / Perlu koordinasi / Perlu perbaikan; (b) Terima sebagai rujukan sah / Minta revisi / Tandai duplikasi. Belum diputuskan. Usulan: pakai (a) karena "Perlu perbaikan" langsung memakai mekanisme revisi yang ada. **Perlu konfirmasi pengguna.**
- Kategori hasil sistem juga dua versi: (a) berpotensi duplikasi / proses berkaitan / tidak ditemukan indikasi; (b) mirip persis / parafrase / perlu tinjauan. Kategori "parafrase" baru bermakna bila ada embeddings, jadi tahap 1 cukup memakai (a). **Perlu konfirmasi pengguna.**
- Penilaian AI kedua bahwa "TF-IDF saja tidak cukup" masuk akal untuk parafrase, tetapi belum dibuktikan pada data SOP nyata; ukur dulu lewat set uji.


### Audit bug dan perbaikan sinkronisasi (16 Des 2026, sesi lanjutan)
Pemeriksaan: typecheck, lint, `next build` bersih; 231 tes Vitest lulus (228 + 3 baru). E2E dan MySQL/browser tidak dijalankan.

Diperbaiki [aktual, tes regresi `src/store/dataAccess.test.ts`; tes sudah dicoba gagal bila perbaikan #1 dicabut]:
1. `pullRemote` memajukan `base`, `server`, dan `revision` sebelum tahu hasilnya dipakai. Bila pengguna mulai menyunting di sela, hasil merge dibuang tetapi `base` sudah maju, sehingga simpan berikutnya menggabung dari status lokal lama (mis. `review` di atas `draft` setelah ditolak). Kini `pullRemote(local, canApply)`: keadaan internal baru maju bila `canApply()` benar (editor tidak sibuk dan `workspaceRef.current` belum berubah); bila tidak, penarikan diulang pada putaran berikutnya.
2. Polling berhenti selamanya setelah satu simpan gagal (status `gagal`). Kini `idle()` menerima `tersimpan` dan `gagal` (penarikan digabung tiga arah dengan suntingan lokal).
3. `GET /api/workspace?since=` kini hanya membaca nomor revisi (`readRevision()` di `server/workspace.ts`) dan baru memuat serta mem-parse seluruh workspace bila revisi berbeda.
4. Sesi habis (401) kini dilempar sebagai `SessionExpiredError`. Penarikan berkala mengarahkan ke `/masuk` bila tidak ada suntingan tertunda; untuk simpan yang gagal, pesan "Sesi berakhir" tetap tampil dan tidak ada pengalihan otomatis, supaya ketikan tidak hilang diam-diam.
[belum terverifikasi] perilaku di browser dengan dua akun sekaligus.

Temuan yang BELUM dikerjakan (urutan saran):
- `scryptSync` pada login dan pembuatan akun memblokir event loop; tidak ada pembatasan percobaan login.
- `GET`/`POST /api/accounts` belum dibungkus `guard` (DB mati menghasilkan 500 polos, bukan 503 JSON).
- Jabatan bisa diubah sendiri dan disalin ke cap pengesahan: Manager bisa tampil sebagai "Direktur" di lembar resmi. Hak akses tetap aman (peran tidak berubah). Perlu keputusan: batasi ke admin atau turunkan jabatan dari peran.
- Penarikan berkala hanya hidup di dalam editor. `NoSopScreen` (Direktur/admin) hanya punya tombol "Muat ulang"; belum ada inbox atau notifikasi pengajuan.
- Satu baris `workspace_state` dengan satu `revision`: tiap simpan mengirim seluruh JSON (termasuk gambar tanda tangan) dan simpan orang lain memicu 409 + merge ulang. Beban belum diuji; pemecahan per dokumen tetap butir "Belum dikerjakan".
- Tes e2e: `e2e/helpers.ts` (`masuk()`) masih memakai login simulasi, jadi hampir pasti gagal; belum dijalankan.
- `src/features/export` masih kosong (Export Word belum ada).
- README basi: masih menyebut "hak akses disaring di browser" dan "login simulasi", serta merujuk `KEPUTUSAN.md` dan `SPEK_BIDANG.md` yang tidak ada di zip (`UJI_PENGGUNA.md` juga merujuk `KEPUTUSAN.md`).
- Butir "Belum" lama (nomor SOP kembar lewat API, judul draf bocor ke pembaca versi terbit, celah audit) belum diperiksa ulang di kode.

### Hak admin, jabatan, dan keamanan login (16 Des 2026, sesi lanjutan 2)
Pemeriksaan: typecheck, lint (0 peringatan), `next build` bersih; 237 tes Vitest lulus (231 sebelumnya + 3 tes throttle + 3 tes `verifyPassword`). Belum dicoba di browser/MySQL.

**Keputusan [dikonfirmasi pengguna]:** jabatan hanya bisa diubah admin. Pengguna biasa hanya mengubah nama.
- `PATCH /api/accounts/me`: hanya `name`. Bila `title` dikirim dan berbeda dari jabatan sekarang, jawab 403.
- `PATCH /api/accounts/[id]` (baru, `app/api/accounts/[id]/route.ts`): admin saja, mengubah `title` akun mana pun.
- UI: "Profil saya" menampilkan jabatan sebagai teks; admin punya daftar "Jabatan akun" (`popovers/AccountTitles.tsx`) di tab Akun.
- Jabatan hanya teks tampilan (tidak ada logika yang membandingkannya; hak akses ditentukan `role`). SOP yang sudah disahkan tetap memuat jabatan saat pengesahan.

**Hak admin: kondisi nyata di kode (dipetakan 16 Des).** Kolom "UI" = ada tampilan yang memakainya.
| Kemampuan | Server | UI |
|---|---|---|
| Buat akun (peran + departemen) | ya | ya (Pengaturan > Akun) |
| Ubah jabatan akun | ya (baru) | ya (baru) |
| Baca semua SOP (hanya baca, level `supervisor`) | ya | ya |
| Pemeriksaan kemiripan SOP | ya | ya |
| Lihat email semua akun | ya | tidak ada daftar akun selain "Jabatan akun" |
| Buat SOP | tidak (403) | tidak |
| Periksa/sahkan SOP | tidak (422) | tidak |
| Hapus SOP | tidak (dicabut 16 Des, sesi 3) | tidak |
| Ubah/hapus folder lama, ubah `config` | tidak (dicabut 16 Des, sesi 3); folder baru boleh bagi semua | tidak |
| Nonaktifkan akun, atur kata sandi sementara | ya (sesi 3) | ya (Kelola akun) |
| Ubah peran/departemen, aktifkan kembali akun | tidak ada | tidak ada |
Teks "Hak admin" yang menjelaskan ini kini tampil di tab Akun untuk admin.

**Perlu keputusan pengguna (tentang admin):**
1. Hapus SOP / ubah folder / ubah `config` oleh admin: server mengizinkan tetapi tidak ada UI dan penghapusan tidak masuk jejak audit. Pilihan: (a) cabut dari server sampai UI-nya dibuat, atau (b) buat UI + catat audit "deleted". Saran: (a), karena izin tanpa UI hanya menambah risiko.
2. Admin belum bisa memperbaiki akun yang salah buat (peran/departemen salah, lupa kata sandi, orang keluar). Satu-satunya jalan sekarang: SQL manual. Saran: tombol Nonaktifkan + Reset kata sandi sementara.

**Diperbaiki (sistem):**
- `scryptSync` diganti `scrypt` async (login dan pembuatan akun tidak lagi memblokir proses). `verifyPassword` kini async dan selalu menghitung hash (hash pembanding bila email tidak terdaftar), jadi waktu jawab tidak membocorkan email mana yang ada.
- Pembatas login (`server/loginThrottle.ts`, tes `loginThrottle.test.ts`): 5 gagal per email dalam 10 menit, lalu 429 + `Retry-After` sampai jendela habis; berhasil masuk menghapus hitungan. Disimpan di memori proses: cukup untuk satu server Laragon; bila nanti lebih dari satu proses, pindahkan ke database. Efek samping: orang lain bisa mengunci akun tertentu 10 menit dengan sengaja salah (diterima untuk aplikasi internal).
- `GET`/`POST /api/accounts` kini dibungkus `guard` (DB mati menjawab 503 JSON).
- Akhir baris: `login/route.ts` dan `accounts/route.ts` sebelumnya CRLF, kini LF (diff besar di dua file itu hanya karena ini).

### Peta redundansi dan komponen (bahan tahap desain/fitur berikutnya)
Tujuan pengguna: setelah sistem/logika/database beres, rapikan fitur dan desain: tiap komponen harus punya tujuan jelas, dan duplikasi dicari.
Temuan awal dari pembacaan kode (belum dibereskan, belum dibuktikan semuanya redundan, perlu ditinjau bersama):
- **Dua sumber daftar departemen:** konstanta `DEFAULT_CONFIG.departments` (dipakai `DEPARTMENTS` di klien, form buat akun, dan validasi API) dan `workspace.config.departments` (tersimpan di database, dipakai penomoran). Tidak ada UI yang mengubah `config`, jadi salinan di database hanya data mati yang bisa menyimpang dari konstanta.
- **`SAMPLE_ACCOUNTS` (akun simulasi)** masih jadi cadangan `allAccounts()` bila direktori akun belum dimuat. Di produksi, kegagalan memuat akun bisa menampilkan nama contoh (Rina, Hendra, ...). Hanya tes yang memerlukannya.
- **Tiga "ruang" untuk hal yang sama:** layar akun ada di `SettingsDialog` (via editor) dan `NoSopScreen` (Direktur/admin) memakai dialog yang sama dengan prop `noop` untuk fitur SOP; tab Data/Pintasan/Tampilan disembunyikan lewat `accountOnly`. Layak dipecah jadi `AccountSettings` mandiri.
- **Status persetujuan tampil di beberapa tempat:** sidebar (daftar masalah), tab Pengesahan (`ApprovalForm`), `ValidationPanel`, `DocumentRail`, dan lembar pengesahan cetak. Perlu dipetakan mana sumber utama dan mana ulangan.
- **Pemeriksa/pengesah:** dropdown + kartu otomatis + data di `approval` + stempel di dokumen. Perlu dicek bahwa semuanya turunan satu sumber.
- **Riwayat:** `doc.history` (tampilan, diisi klien), jejak audit `audit` (server/klien), `approval` riwayat per orang (tombol "Riwayat"), dan `versions`/`revisions`. Empat konsep "riwayat" dengan isi sebagian tumpang tindih.
- **Pembaca:** `UJI_PENGGUNA.md` dan README memuat petunjuk yang sudah tidak sesuai (login simulasi, `KEPUTUSAN.md`).
Langkah berikut yang disarankan: satu per satu, tulis "tujuan komponen" (satu kalimat) lalu putuskan pertahankan, gabung, atau hapus.

### Pencabutan hak admin tanpa UI, kelola akun, sesi (16 Des 2026, sesi lanjutan 3)
Keputusan [dikonfirmasi pengguna: "Boleh" atas dua saran]: (1) cabut hapus SOP, ubah folder, ubah `config` dari server; (2) tambah Nonaktifkan akun dan Reset kata sandi untuk admin.
Pemeriksaan: typecheck, lint, `next build` bersih; 240 tes Vitest lulus. Belum dicoba di browser/MySQL.

[aktual]
- `applyWorkspaceUpdate` (`workspaceAccess.ts`): menghapus SOP ditolak untuk semua orang (403 "SOP tidak bisa dihapus dari aplikasi"); `config` selalu dari server; folder hanya bertambah. Tes baru menggantikan tes "admin boleh menghapus SOP". Bila nanti hapus SOP dibuat, wajib sekaligus: tombol, konfirmasi bernama, jenis audit `deleted`.
- `PATCH /api/accounts/[id]` (admin saja), satu permintaan satu perubahan: `{title}`, `{password}` (min 12; ganti hash), `{active:false}` (akun admin tidak bisa dinonaktifkan dari aplikasi, 422). Akun nonaktif langsung ditolak di semua API karena `findAuthById` hanya memuat akun aktif.
- Sesi kini terikat hash kata sandi (`server/auth.ts`: `createSession(userId, passwordHash)`, `parseSession`, `sessionValid`; tes `auth.test.ts`). Reset kata sandi membatalkan semua sesi lama akun itu. **Akibat saat dipasang: semua sesi yang sedang berjalan tidak sah, semua orang masuk ulang sekali.**
- UI `popovers/AccountManager.tsx` (menggantikan `AccountTitles.tsx`): per akun ubah jabatan, atur kata sandi sementara, nonaktifkan (konfirmasi dua langkah yang menyebut dampaknya). Kotak "Hak admin" diperbarui.

[belum, perlu keputusan atau pekerjaan]
- Pengguna biasa belum bisa mengganti kata sandinya sendiri, dan kata sandi sementara dari admin tidak dipaksa diganti. Artinya admin tahu kata sandi akun itu selamanya. Saran: tab Akun > "Ganti kata sandi" (kata sandi lama + baru) dan penanda wajib ganti setelah reset.
- Akun nonaktif tidak bisa diaktifkan kembali dari aplikasi (email tetap terpakai, jadi tidak bisa dibuat ulang). Jalan sekarang: `UPDATE users SET is_active = TRUE WHERE email = ...`. Saran bila sering terjadi: daftar "Akun nonaktif" + tombol Aktifkan.
- Peran dan departemen akun tidak bisa diubah (salah buat = nonaktifkan lalu buat dengan email lain).
- SOP yang sedang menunggu akun yang dinonaktifkan macet sampai pemiliknya menarik pengajuan lalu mengajukan ulang (sudah disebut di konfirmasi UI). Belum ada jalur admin untuk menggantikan pemeriksa/pengesah.
- Entri audit untuk tindakan admin (buat akun, ubah jabatan, reset kata sandi, nonaktifkan) belum ada; jejak audit saat ini per SOP, bukan per sistem.
