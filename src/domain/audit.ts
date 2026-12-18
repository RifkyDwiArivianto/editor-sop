import { uid, type Sop, type SopMeta } from "./sop";

/** Jenis kejadian yang dicatat di log audit. */
export const AUDIT_KINDS = [
  "created",
  "number-assigned",
  "field-changed",
  "submitted",
  "approved",
  "rejected",
  "withdrawn",
  "published",
  "obsolete",
  "version-created",
  "version-restored",
  "draft-created",
  "draft-deleted",
  "shared",
  "share-changed",
  "share-revoked",
  "printed",
  "exported",
  "imported",
  "owner-transferred",
  "decider-replaced",
] as const;
export type AuditKind = (typeof AUDIT_KINDS)[number];

/** Pelaku dan dokumen yang dikenai kejadian. Dipisah dari teks supaya log bisa disaring per dokumen. */
export interface AuditActor {
  id: string;
  name: string;
}
export interface AuditTarget {
  docId: string;
  number: string;
}

/** Satu baris log. `at` berformat ISO; `actor` adalah nama pelaku saat kejadian (nama bisa berubah, id tidak). */
export interface AuditEntry {
  id: string;
  at: string;
  actorId: string;
  actor: string;
  kind: AuditKind;
  docId: string;
  number: string;
  detail: string;
  /** catatan yang ditulis pelaku saat memutuskan (menolak, menyetujui); dipakai untuk menelusuri keputusan per orang */
  note?: string;
}

export function makeAudit(
  kind: AuditKind,
  actor: AuditActor,
  target: AuditTarget,
  detail: string,
  at: string = new Date().toISOString(),
  note?: string,
): AuditEntry {
  return { id: uid("au"), at, actorId: actor.id, actor: actor.name, kind, docId: target.docId, number: target.number, detail, ...(note ? { note } : {}) };
}

/**
 * Satu-satunya cara menambah log: mengembalikan larik baru dengan entri di akhir (terlama di depan).
 * Tidak ada fungsi untuk mengubah atau menghapus entri, jadi log hanya bisa bertambah.
 */
export function appendAudit(log: readonly AuditEntry[], ...entries: AuditEntry[]): AuditEntry[] {
  return [...log, ...entries];
}

export function isAuditEntry(x: unknown): x is AuditEntry {
  if (typeof x !== "object" || x === null) return false;
  const e = x as Record<string, unknown>;
  return (
    typeof e.id === "string" &&
    typeof e.at === "string" &&
    typeof e.actorId === "string" &&
    typeof e.actor === "string" &&
    typeof e.docId === "string" &&
    typeof e.number === "string" &&
    typeof e.detail === "string" &&
    typeof e.kind === "string" &&
    (AUDIT_KINDS as readonly string[]).includes(e.kind)
  );
}

/** Bentuk lama (log per dokumen, tanpa id pelaku): dipakai hanya oleh migrasi. */
export function upgradeLegacyAudit(x: unknown, target: AuditTarget): AuditEntry | null {
  if (typeof x !== "object" || x === null) return null;
  const e = x as Record<string, unknown>;
  const ok =
    typeof e.id === "string" && typeof e.at === "string" && typeof e.actor === "string" &&
    typeof e.detail === "string" && typeof e.kind === "string" && (AUDIT_KINDS as readonly string[]).includes(e.kind);
  if (!ok) return null;
  return {
    id: e.id as string,
    at: e.at as string,
    actorId: typeof e.actorId === "string" ? e.actorId : "",
    actor: e.actor as string,
    kind: e.kind as AuditKind,
    docId: typeof e.docId === "string" ? e.docId : target.docId,
    number: typeof e.number === "string" ? e.number : target.number,
    detail: e.detail as string,
  };
}

const clip = (text: string, max = 60) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const show = (v: unknown) => clip(typeof v === "string" ? JSON.stringify(v) : JSON.stringify(v) ?? "");

/** Nama bidang yang ditampilkan di log (bahasa Indonesia). Bidang yang tidak terdaftar memakai nama aslinya. */
const FIELD_LABEL: Record<string, string> = {
  organization: "nama instansi", unit: "unit kerja", address: "alamat dan kontak", title: "judul", logo: "logo",
  purpose: "tujuan", scope: "ruang lingkup", legalBasis: "dasar hukum", qualifications: "kualifikasi pelaksana",
  equipment: "peralatan", warnings: "peringatan", definitions: "definisi", recording: "pencatatan", relations: "keterkaitan",
  classification: "klasifikasi", createdAt: "tanggal pembuatan", effectiveAt: "tanggal efektif", reviewAt: "tanggal tinjau ulang", approvedByName: "pengesah",
  actors: "pelaksana", steps: "langkah", relatedDocs: "dokumen terkait", distribution: "distribusi", view: "tampilan",
};
const labelOf = (key: string) => FIELD_LABEL[key] ?? key;

const LIST_FIELDS = ["actors", "steps", "relatedDocs", "definitions", "distribution"] as const;
const LIST_LABEL: Record<(typeof LIST_FIELDS)[number], string> = {
  actors: "pelaksana",
  steps: "langkah",
  relatedDocs: "dokumen terkait",
  definitions: "istilah",
  distribution: "distribusi",
};

/**
 * Ringkasan perubahan antara dua keadaan SOP, satu baris per bidang. Nilai dipotong supaya log
 * tidak membengkak (daftar langkah tidak ditulis utuh, hanya jumlahnya).
 */
export function describeChanges(before: Sop, after: Sop): string[] {
  const out: string[] = [];
  for (const key of Object.keys(after.meta) as (keyof SopMeta)[]) {
    if (key === "number" || key === "version" || key === "revisedAt") continue;
    const a = before.meta[key];
    const b = after.meta[key];
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    if (key === "logo") out.push(`meta.logo: ${a ? "Logo tersedia" : "Kosong"} → ${b ? "Logo tersedia" : "Kosong"}`);
    else out.push(`${labelOf(key)}: ${show(a)} → ${show(b)}`);
  }
  for (const key of LIST_FIELDS) {
    if (JSON.stringify(before[key]) === JSON.stringify(after[key])) continue;
    const label = LIST_LABEL[key];
    out.push(`${label}: ${before[key].length} → ${after[key].length} entri (isi diubah)`);
  }
  if (JSON.stringify(before.view) !== JSON.stringify(after.view)) out.push("pengaturan tampilan dokumen diubah");
  return out;
}

/**
 * Merapikan teks log lama untuk ditampilkan: nilai berupa daftar atau objek JSON (yang dulu ditulis utuh)
 * diringkas menjadi jumlah entri, dan nama bidang diterjemahkan. Teks yang sudah ringkas tidak diubah.
 */
export function tidyAuditDetail(detail: string): string {
  const m = /^(?:meta\.)?([A-Za-z]+): ([\s\S]+?) → ([\s\S]+)$/.exec(detail);
  if (!m || !(m[1] in FIELD_LABEL)) return detail;
  const jsonLike = (v: string) => /^[[{]/.test(v.trim());
  const brief = (raw: string): string => {
    if (!jsonLike(raw)) return raw;
    try {
      const v: unknown = JSON.parse(raw);
      return Array.isArray(v) ? `${v.length} entri` : "diubah";
    } catch {
      return clip(raw.replace(/\s+/g, " "), 40);
    }
  };
  return `${labelOf(m[1])}: ${brief(m[2])} → ${brief(m[3])}`;
}
