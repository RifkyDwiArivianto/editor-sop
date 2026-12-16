/**
 * Data demo untuk deteksi tumpang tindih (panel Pengesahan → "Kemungkinan tumpang tindih").
 *
 * Dua SOP berstatus "Ditinjau" yang sengaja mirip dengan SOP yang sudah terbit di seed-demo.mjs:
 *   A. SOP/PLY/003/2026  Penanganan Surat Masuk Layanan Publik  (Pelayanan Publik)
 *      ↔ SOP/SEK/001/2026 Penanganan Surat Masuk (Kesekretariatan): tumpang tindih KUAT
 *        (judul, tujuan/lingkup, langkah, dasar hukum, pelaksana). Rujukan Keterkaitan: 1 berlaku,
 *        1 tidak berlaku (SOP 2025), 1 tidak ditemukan.
 *   B. SOP/KEU/002/2026  Penggantian Biaya Operasional (Reimbursement)  (Keuangan)
 *      ↔ SOP/KEU/001/2026 Pengajuan dan Pertanggungjawaban Uang Muka Kerja: tumpang tindih SEDANG
 *        (judul berbeda, tetapi langkah kerja dan pelaksana banyak yang sama).
 *
 * Yang melihat panelnya: Manager, Direktur, admin. Masuk sebagai Rizal (Manager Pelayanan Publik) untuk A
 * atau Agus (Manager Keuangan) untuk B.
 */

const initialsOf = (name) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "NP";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};
const person = (u) => ({ accountId: u.id, name: u.name, title: u.title });

const SURAT_LEGAL =
  "Undang-Undang Nomor 43 Tahun 2009 tentang Kearsipan.\nPeraturan Pemerintah Nomor 28 Tahun 2012 tentang Pelaksanaan UU Nomor 43 Tahun 2009 tentang Kearsipan.\nPedoman Tata Naskah Perusahaan Nomor PED/ADM/001/2025.";

export function buildSuratLayananSop(owner, reviewer, approver) {
  return {
    schemaVersion: 3,
    id: "sop_demo_surat_layanan",
    meta: {
      logo: "",
      organization: "PT Nusantara Mitra Sejahtera · Unit Layanan Warga",
      address: "Jl. Contoh Raya No. 12, Jakarta Selatan 12000",
      unit: "Divisi Administrasi · Bagian Pelayanan Publik",
      title: "Penanganan Surat Masuk Layanan Publik",
      purpose:
        "Memastikan setiap surat masuk yang diterima loket layanan diterima, dicatat, diteruskan kepada unit yang berwenang, dan diarsipkan secara tertib, tepat waktu, serta dapat ditelusuri.",
      scope:
        "Berlaku untuk seluruh surat resmi yang masuk melalui kurir, pos, maupun surel resmi ke loket layanan, sejak diterima petugas sampai diarsipkan. Surat berklasifikasi rahasia dan surat pribadi tidak termasuk.",
      number: "SOP/PLY/003/2026",
      version: "1.0",
      createdAt: "2026-12-14",
      revisedAt: "",
      effectiveAt: "",
      reviewAt: "",
      legalBasis: SURAT_LEGAL,
      qualifications: "Petugas Loket\n- Memahami klasifikasi surat dan penggunaan aplikasi persuratan.",
      relations:
        "SOP/SEK/001/2026 Penanganan Surat Masuk.\nSOP/SEK/001/2025 Prosedur Pengarsipan Surat Manual (2025).\nSOP/PLY/009/2026 Pengaduan Layanan.",
      equipment: "Aplikasi persuratan, stempel agenda, lembar disposisi, dan lemari arsip.",
      warning: "Surat bertanda Rahasia tidak boleh dibuka oleh petugas loket dan langsung diteruskan dalam keadaan tersegel.",
      recording: "",
      recordingRecords: [
        { id: "rec_pl_1", name: "Buku agenda surat masuk", responsible: "Petugas Loket", location: "Aplikasi persuratan", retention: "5 tahun" },
      ],
      preparedByTitle: owner.title,
      preparedByName: owner.name,
      approvedByTitle: approver.title,
      approvedByName: approver.name,
    },
    status: "review",
    approval: {
      owner: person(owner),
      reviewer: person(reviewer),
      approver: person(approver),
      submittedAt: "2026-12-14T09:30:00.000Z",
    },
    revisions: [
      { version: "1.0", date: "2026-12-14", description: "Penyusunan awal prosedur surat masuk di loket layanan.", createdBy: owner.name, approvedBy: "" },
    ],
    distribution: [{ unit: "Bagian Pelayanan Publik", form: "elektronik" }],
    definitions: [{ term: "Disposisi", meaning: "Arahan tertulis pimpinan atas surat, berisi unit tujuan, tindak lanjut, dan batas waktu." }],
    relatedDocs: [],
    actors: [
      { id: "a1", name: "Petugas Persuratan" },
      { id: "a2", name: "Manager Pelayanan Publik" },
      { id: "a3", name: "Direktur" },
      { id: "a4", name: "Unit Tujuan" },
    ],
    steps: [
      { id: "s1", type: "start", text: "Mulai: surat diterima dari kurir, pos, atau surel resmi.", actorId: "a1", next: [{ to: "s2" }] },
      { id: "s2", type: "process", text: "Menerima surat dan memeriksa kelengkapan, alamat tujuan, serta tanda tangan pengirim.", actorId: "a1", duration: "5 menit", next: [{ to: "s3" }] },
      { id: "s3", type: "process", text: "Meregistrasi surat: stempel agenda, nomor agenda, input aplikasi, dan lembar disposisi.", actorId: "a1", duration: "10 menit", next: [{ to: "s4" }] },
      { id: "s4", type: "decision", text: "Menelaah isi dan sifat surat, lalu menentukan perlu tidaknya arahan Direktur.", actorId: "a2", duration: "30 menit", next: [{ to: "s5", label: "Perlu" }, { to: "s6", label: "Tidak" }] },
      { id: "s5", type: "process", text: "Memberikan arahan dan disposisi atas surat strategis atau lintas unit.", actorId: "a3", duration: "1 hari kerja", next: [{ to: "s6" }] },
      { id: "s6", type: "process", text: "Mendistribusikan surat asli beserta disposisi ke unit tujuan dan meminta tanda terima.", actorId: "a1", duration: "1 jam", next: [{ to: "s7" }] },
      { id: "s7", type: "process", text: "Memindai surat dan disposisi, memperbarui status di aplikasi, lalu mengarsipkan salinan.", actorId: "a1", duration: "1 hari kerja", next: [{ to: "s8" }] },
      { id: "s8", type: "end", text: "Selesai.", actorId: "a1", next: [] },
    ],
  };
}

export function buildReimburseSop(owner, reviewer, approver) {
  return {
    schemaVersion: 3,
    id: "sop_demo_reimburse",
    meta: {
      logo: "",
      organization: "PT Nusantara Mitra Sejahtera",
      address: "Jl. Contoh Raya No. 12, Jakarta Selatan 12000 · keuangan@nusantaramitra.example",
      unit: "Divisi Administrasi · Bagian Keuangan",
      title: "Penggantian Biaya Operasional (Reimbursement)",
      purpose:
        "Menjamin penggantian biaya operasional yang sudah dikeluarkan pegawai berjalan akuntabel, sesuai pagu anggaran, dan diselesaikan tepat waktu.",
      scope:
        "Berlaku untuk seluruh pegawai dan unit kerja yang mengajukan penggantian biaya kegiatan operasional di lingkungan PT Nusantara Mitra Sejahtera.",
      number: "SOP/KEU/002/2026",
      classification: "Terbatas",
      version: "1.0",
      createdAt: "2026-12-14",
      revisedAt: "",
      effectiveAt: "",
      reviewAt: "",
      legalBasis: "Peraturan Perusahaan tentang Pedoman Pengelolaan Keuangan Nomor PED/KEU/002/2025.",
      qualifications: "SPV Keuangan\n- Memahami verifikasi bukti transaksi dan perpajakan dasar.",
      relations: "SOP/KEU/001/2026 Pengajuan dan Pertanggungjawaban Uang Muka Kerja.",
      equipment: "Aplikasi keuangan internal, formulir penggantian biaya, dan rekening bank perusahaan.",
      warning: "Pengajuan wajib dilampiri kwitansi asli dan diajukan maksimal 7 hari kerja setelah biaya dikeluarkan.",
      recording: "",
      recordingRecords: [
        { id: "rec_rb_1", name: "Formulir penggantian biaya", responsible: "SPV Keuangan", location: "Aplikasi keuangan", retention: "5 tahun" },
      ],
      preparedByTitle: owner.title,
      preparedByName: owner.name,
      approvedByTitle: approver.title,
      approvedByName: approver.name,
    },
    status: "review",
    approval: {
      owner: person(owner),
      reviewer: person(reviewer),
      approver: person(approver),
      submittedAt: "2026-12-14T13:00:00.000Z",
    },
    revisions: [
      { version: "1.0", date: "2026-12-14", description: "Penyusunan awal prosedur penggantian biaya operasional.", createdBy: owner.name, approvedBy: "" },
    ],
    distribution: [{ unit: "Bagian Keuangan", form: "elektronik" }, { unit: "Seluruh Manager", form: "elektronik" }],
    definitions: [],
    relatedDocs: [],
    actors: [
      { id: "a_pemohon", name: "Pemohon Unit" },
      { id: "a_staf_keu", name: "SPV Keuangan" },
      { id: "a_kabag_keu", name: "Manager Keuangan" },
      { id: "a_kadiv", name: "Direktur" },
    ],
    steps: [
      { id: "s1", type: "start", text: "Mulai", actorId: "a_pemohon", next: [{ to: "s2" }] },
      { id: "s2", type: "document", text: "Mengisi formulir pengajuan penggantian biaya beserta rincian biaya dan kwitansi asli", actorId: "a_pemohon", next: [{ to: "s3" }] },
      { id: "s3", type: "process", text: "Memeriksa kelengkapan berkas dan memastikan pemohon tidak memiliki tunggakan pertanggungjawaban sebelumnya", actorId: "a_staf_keu", duration: "1 hari kerja", next: [{ to: "s4" }] },
      { id: "s4", type: "decision", text: "Apakah nominal pengajuan melebihi Rp 10.000.000?", actorId: "a_kabag_keu", duration: "1 hari kerja", next: [{ to: "s5", label: "Ya" }, { to: "s6", label: "Tidak" }] },
      { id: "s5", type: "process", text: "Meninjau dan memberikan persetujuan tingkat divisi untuk pengajuan di atas batas kewenangan bagian", actorId: "a_kadiv", duration: "1 hari kerja", next: [{ to: "s6" }] },
      { id: "s6", type: "process", text: "Melakukan transfer dana penggantian ke rekening pemohon dan mencatat pada buku kas", actorId: "a_staf_keu", duration: "1 hari kerja", next: [{ to: "s7" }] },
      { id: "s7", type: "process", text: "Memverifikasi kesesuaian bukti pengeluaran, menutup pengajuan, dan mengarsipkan berkas", actorId: "a_staf_keu", duration: "1 hari kerja", next: [{ to: "s8" }] },
      { id: "s8", type: "end", text: "Selesai", actorId: "a_staf_keu", next: [] },
    ],
  };
}

/** Rekaman dokumen untuk workspace (bentuk sama dengan entri `docs` di seed-demo.mjs). */
export function overlapDocRecord({ sop, folderId, departmentId, owner, reviewer, admin, draftId, submittedAt, shortId }) {
  const day = new Date(submittedAt);
  const dd = `${String(day.getUTCDate()).padStart(2, "0")} Des`;
  const hh = `${String(day.getUTCHours() + 7).padStart(2, "0")}.${String(day.getUTCMinutes()).padStart(2, "0")}`;
  return {
    id: sop.id,
    title: sop.meta.title,
    number: sop.meta.number,
    folderId,
    updatedAt: submittedAt,
    shared: true,
    activeDraftId: draftId,
    drafts: [{ id: draftId, name: "Draf 1.0", updatedAt: submittedAt, sop }],
    versions: [],
    history: [
      { id: `hx_${shortId}_1`, date: dd, initials: initialsOf(owner.name), text: `${owner.name} membuat SOP ini`, time: hh },
      { id: `hx_${shortId}_2`, date: dd, initials: initialsOf(owner.name), text: `${owner.name} mengajukan SOP untuk ditinjau`, time: hh },
    ],
    comments: [],
    shares: [
      { id: `sh_${shortId}_1`, initials: initialsOf(owner.name), name: owner.name, role: "Pemilik", accountId: owner.id },
      { id: `sh_${shortId}_2`, initials: initialsOf(reviewer.name), name: reviewer.name, role: "Dapat melihat", accountId: reviewer.id },
      { id: `sh_${shortId}_3`, initials: initialsOf(admin.name), name: admin.name, role: "Dapat melihat", accountId: admin.id },
    ],
    ownerId: owner.id,
    ownerName: owner.name,
    ownerDepartmentId: departmentId,
  };
}

export const overlapAudit = (sop, owner, at, id) => ({
  id,
  at,
  actorId: owner.id,
  actor: owner.name,
  kind: "submitted",
  docId: sop.id,
  number: sop.meta.number,
  detail: "SOP diajukan untuk ditinjau",
});
