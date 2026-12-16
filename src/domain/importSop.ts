import type { Sop } from "./sop";

/**
 * Berkas JSON hasil impor tidak dipercaya untuk bidang yang dijaga sistem. Isi dokumen (judul, dasar SOP,
 * pelaksana, langkah, tampilan) diambil dari berkas; status, nomor, versi, persetujuan, dan riwayat revisi
 * tetap milik dokumen yang sedang dibuka. Tanpa ini, berkas yang disunting tangan bisa membawa status
 * "Terbit", cap persetujuan, atau nomor SOP sendiri melewati alur persetujuan.
 */
export function sanitizeImportedSop(imported: Sop, current: Sop): Sop {
  return {
    ...imported,
    id: current.id,
    status: "draft",
    approval: {
      owner: current.approval.owner,
      changeDescription: current.approval.changeDescription,
      changedSections: current.approval.changedSections,
    },
    revisions: current.revisions,
    meta: {
      ...imported.meta,
      number: current.meta.number,
      version: current.meta.version,
      createdAt: current.meta.createdAt,
      revisedAt: current.meta.revisedAt,
    },
  };
}
