import { z } from "zod";

/** Skema 3: pencatatan audit berbentuk tabel; skema lama dimigrasikan tanpa membuang teks. */
export const SCHEMA_VERSION = 4 as const;

export const DOC_STATUSES = ["draft", "review", "approved", "published", "obsolete"] as const;
export type DocStatus = (typeof DOC_STATUSES)[number];

export const DOC_STATUS_LABEL: Record<DocStatus, string> = {
  draft: "Draf",
  review: "Ditinjau",
  approved: "Disetujui",
  published: "Terbit",
  obsolete: "Tidak berlaku",
};

export const STEP_TYPES = ["start", "process", "decision", "document", "end"] as const;
export type StepType = (typeof STEP_TYPES)[number];

export const STEP_TYPE_LABEL: Record<StepType, string> = {
  start: "Mulai",
  process: "Proses",
  decision: "Keputusan",
  document: "Dokumen",
  end: "Selesai",
};

/** Tingkat kerahasiaan dokumen; kosong = belum ditentukan. */
export const CLASSIFICATIONS = ["Internal", "Terbatas", "Rahasia"] as const;

const text = z.string();
const metaText = z.string().default("");

export const RecordingSchema = z.object({
  id: z.string().min(1),
  name: text.default(""),
  responsible: text.default(""),
  location: text.default(""),
  retention: text.default(""),
});
export const ActorSchema = z.object({ id: z.string().min(1), name: text });
export const BranchSchema = z.object({ to: text, label: text.optional() });
export const StepSchema = z.object({
  id: z.string().min(1),
  type: z.enum(STEP_TYPES),
  text,
  /** teks singkat di dalam simbol flowchart; kosong = pakai uraian */
  label: text.optional(),
  actorId: z.string().min(1),
  completeness: text.optional(),
  duration: text.optional(),
  output: text.optional(),
  note: text.optional(),
  next: z.array(BranchSchema),
  /** titik kendali mutu: ditandai pada langkah yang menjadi pemeriksaan penting */
  controlPoint: z.boolean().optional(),
  /** id dokumen/formulir terkait (lihat Sop.relatedDocs) yang dipakai pada langkah ini */
  relatedDocIds: z.array(z.string()).optional(),
  layoutOffset: z.object({ dx: z.number(), dy: z.number() }).optional(),
});

export const MetaSchema = z.object({
  /** logo instansi sebagai data URL kecil (sudah diperkecil di browser); kosong = tanpa logo */
  logo: metaText,
  organization: metaText,
  /** alamat dan kontak instansi, satu baris di bawah nama pada kop */
  address: metaText,
  unit: metaText,
  title: metaText,
  /** tujuan dan ruang lingkup SOP (bagian Dasar SOP) */
  purpose: metaText,
  scope: metaText,
  number: metaText,
  /** klasifikasi akses dokumen (lihat CLASSIFICATIONS) */
  classification: metaText,
  version: metaText,
  createdAt: metaText,
  revisedAt: metaText,
  /** tanggal mulai berlaku dan tanggal tinjau ulang (ISO yyyy-mm-dd) */
  effectiveAt: metaText,
  reviewAt: metaText,
  legalBasis: metaText,
  qualifications: metaText,
  relations: metaText,
  equipment: metaText,
  warning: metaText,
  recording: metaText,
  recordingRecords: z.array(RecordingSchema).default([]),
  preparedByTitle: metaText,
  preparedByName: metaText,
  approvedByTitle: metaText,
  approvedByName: metaText,
});

/** Pengaturan tampilan dokumen cetak. Semua opsional: yang kosong memakai bawaan (lihat docView.ts), jadi SOP lama tetap valid. */
export const DocViewSchema = z.object({
  orientation: z.enum(["auto", "portrait", "landscape"]).optional(),
  font: z.enum(["default", "times", "arial"]).optional(),
  fontPt: z.number().int().min(8).max(12).optional(),
  density: z.enum(["tight", "normal", "loose"]).optional(),
  show: z
    .object({
      kop: z.boolean().optional(),
      identity: z.boolean().optional(),
      hideEmptyRows: z.boolean().optional(),
      quality: z.boolean().optional(),
      note: z.boolean().optional(),
      header: z.boolean().optional(),
      signature: z.boolean().optional(),
    })
    .optional(),
});

export const PersonSchema = z.object({ accountId: text.optional(), name: text, title: text.default("") });
/** Cap persetujuan: siapa, jabatan, dan kapan (ISO). */
/** `signature` = gambar tanda tangan (data URL PNG) yang disalin server dari akun saat memeriksa atau mengesahkan. */
export const StampSchema = PersonSchema.extend({ at: text, recordId: text.optional(), signature: text.optional(), note: text.optional() });
export const RejectionSchema = StampSchema.extend({
  reason: text,
  stage: z.enum(["review", "approval"]),
});

/** Penyusun, peninjau, dan pengesah beserta cap persetujuannya. Semua kosong selama SOP masih Draf. */
export const ApprovalSchema = z.object({
  owner: PersonSchema.optional(),
  reviewer: PersonSchema.optional(),
  approver: PersonSchema.optional(),
  submittedAt: text.optional(),
  /** tanda tangan penyusun saat mengajukan (opsional); disalin server dari akun */
  ownerSignature: text.optional(),
  reviewedStamp: StampSchema.optional(),
  approvedStamp: StampSchema.optional(),
  /** penolakan terakhir; dikosongkan saat diajukan lagi */
  rejection: RejectionSchema.optional(),
  /** uraian wajib yang dibawa bersama draf versi baru sampai versi itu terbit */
  changeDescription: text.optional(),
  /** bab/bagian yang diubah pada versi baru (mis. "Bagian 6.1 & 7"); ikut ke riwayat revisi saat terbit */
  changedSections: text.optional(),
});

export const RevisionSchema = z.object({
  version: text.default(""),
  date: text.default(""),
  description: text.default(""),
  /** bagian/bab yang diubah pada revisi ini; kosong untuk SOP lama */
  sections: text.default(""),
  createdBy: text.default(""),
  approvedBy: text.default(""),
});
export const DistributionSchema = z.object({
  unit: text.default(""),
  form: z.enum(["cetak", "elektronik"]).default("elektronik"),
});
export const DefinitionSchema = z.object({ term: text.default(""), meaning: text.default("") });
export const RelatedDocSchema = z.object({ id: z.string().min(1), name: text.default(""), code: text.default("") });

export const SopSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    id: z.string().min(1),
    meta: MetaSchema,
    view: DocViewSchema.optional(),
    status: z.enum(DOC_STATUSES).default("draft"),
    approval: ApprovalSchema.default({}),
    revisions: z.array(RevisionSchema).default([]),
    distribution: z.array(DistributionSchema).default([]),
    definitions: z.array(DefinitionSchema).default([]),
    relatedDocs: z.array(RelatedDocSchema).default([]),
    actors: z.array(ActorSchema).min(1),
    steps: z.array(StepSchema),
  })
  .superRefine((sop, ctx) => {
    const actorIds = new Set<string>();
    sop.actors.forEach((a, i) => {
      if (actorIds.has(a.id)) {
        ctx.addIssue({ code: "custom", path: ["actors", i, "id"], message: "ID pelaksana ganda" });
      }
      actorIds.add(a.id);
    });
    const docIds = new Set<string>();
    sop.relatedDocs.forEach((d, i) => {
      if (docIds.has(d.id)) {
        ctx.addIssue({ code: "custom", path: ["relatedDocs", i, "id"], message: "ID dokumen terkait ganda" });
      }
      docIds.add(d.id);
    });
    const stepIds = new Set(sop.steps.map((s) => s.id));
    if (stepIds.size !== sop.steps.length) {
      ctx.addIssue({ code: "custom", path: ["steps"], message: "ID langkah ganda" });
    }
    sop.steps.forEach((s, i) => {
      (s.relatedDocIds ?? []).forEach((docId, j) => {
        if (!docIds.has(docId)) {
          ctx.addIssue({ code: "custom", path: ["steps", i, "relatedDocIds", j], message: "dokumen terkait tidak ditemukan" });
        }
      });
      if (!actorIds.has(s.actorId)) {
        ctx.addIssue({ code: "custom", path: ["steps", i, "actorId"], message: "pelaksana tidak ditemukan" });
      }
      s.next.forEach((n, j) => {
        if (n.to !== "" && !stepIds.has(n.to)) {
          ctx.addIssue({ code: "custom", path: ["steps", i, "next", j, "to"], message: "tujuan langkah tidak ditemukan" });
        }
      });
    });
  });

export type Actor = z.infer<typeof ActorSchema>;
export type Branch = z.infer<typeof BranchSchema>;
export type Step = z.infer<typeof StepSchema>;
export type SopMeta = z.infer<typeof MetaSchema>;
export type SopView = z.infer<typeof DocViewSchema>;
export type Person = z.infer<typeof PersonSchema>;
export type Stamp = z.infer<typeof StampSchema>;
export type Approval = z.infer<typeof ApprovalSchema>;
export type Revision = z.infer<typeof RevisionSchema>;
export type Distribution = z.infer<typeof DistributionSchema>;
export type Definition = z.infer<typeof DefinitionSchema>;
export type RelatedDoc = z.infer<typeof RelatedDocSchema>;
export type Recording = z.infer<typeof RecordingSchema>;
export type Sop = z.infer<typeof SopSchema>;

export const uid = (prefix = "id") => `${prefix}_${Math.random().toString(36).slice(2, 8)}`;

export const emptyMeta = (): SopMeta => MetaSchema.parse({});

/** Bidang skema 2 pada SOP baru: Draf tanpa persetujuan dan tanpa tabel isian. */
export const emptyExtras = (): Pick<Sop, "status" | "approval" | "revisions" | "distribution" | "definitions" | "relatedDocs"> => ({
  status: "draft",
  approval: {},
  revisions: [],
  distribution: [],
  definitions: [],
  relatedDocs: [],
});

export function createEmptySop(id: string, today = new Date().toISOString().slice(0, 10)): Sop {
  const a1 = uid("a");
  const a2 = uid("a");
  const s1 = uid("s");
  const s2 = uid("s");
  const s3 = uid("s");
  return {
    schemaVersion: SCHEMA_VERSION,
    id,
    meta: { ...emptyMeta(), createdAt: today, version: "1.0" },
    ...emptyExtras(),
    actors: [
      { id: a1, name: "Pelaksana 1" },
      { id: a2, name: "Pelaksana 2" },
    ],
    steps: [
      { id: s1, type: "start", text: "Mulai", actorId: a1, next: [{ to: s2 }] },
      { id: s2, type: "process", text: "Kegiatan pertama", actorId: a1, next: [{ to: s3 }] },
      { id: s3, type: "end", text: "Selesai", actorId: a2, next: [] },
    ],
  };
}
