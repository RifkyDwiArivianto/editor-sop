import { SCHEMA_VERSION, emptyExtras, emptyMeta, type Sop } from "@/domain/sop";

/** Contoh statis untuk beranda: menunjukkan hasil flowchart, bukan template resmi. */
export const heroSop: Sop = {
  schemaVersion: SCHEMA_VERSION,
  id: "hero",
  meta: { ...emptyMeta(), title: "Permohonan surat keterangan" },
  ...emptyExtras(),
  actors: [
    { id: "a1", name: "Pemohon" },
    { id: "a2", name: "Petugas loket" },
    { id: "a3", name: "Kepala desa" },
  ],
  steps: [
    { id: "s1", type: "start", text: "Mulai", actorId: "a1", next: [{ to: "s2" }] },
    { id: "s2", type: "process", text: "Mengajukan berkas permohonan", actorId: "a1", next: [{ to: "s3" }] },
    { id: "s3", type: "process", text: "Memeriksa kelengkapan berkas", actorId: "a2", next: [{ to: "s4" }] },
    { id: "s4", type: "decision", text: "Berkas lengkap?", actorId: "a2", next: [{ to: "s5", label: "Ya" }, { to: "s2", label: "Tidak" }] },
    { id: "s5", type: "process", text: "Menandatangani surat", actorId: "a3", next: [{ to: "s6" }] },
    { id: "s6", type: "document", text: "Surat diserahkan", actorId: "a2", next: [{ to: "s7" }] },
    { id: "s7", type: "end", text: "Selesai", actorId: "a1", next: [] },
  ],
};
