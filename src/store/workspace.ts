import { appendAudit, makeAudit, type AuditEntry, type AuditKind } from "@/domain/audit";
import { FALLBACK_UNIT_CODE, defaultConfig, type AppConfig } from "@/domain/config";
import { SHARED_DIVISION_NAME, allAccounts, approverCandidates, reviewerCandidates, toPerson, type Account } from "@/domain/accounts";
import { allocateNumber, type Counters } from "@/domain/numbering";
import { createEmptySop, uid, type DocStatus, type Sop } from "@/domain/sop";

export { nextVersionOptions } from "@/domain/version";

/** Versi bentuk data workspace (terpisah dari skema SOP). 3 = identitas lewat accountId, log audit global. */
export const WORKSPACE_VERSION = 3;

export type SidebarTheme = "plain" | "space";

/** Preferensi tampilan saja. Identitas pengguna datang dari sesi login, bukan dari sini. */
export interface UiPrefs {
  theme: SidebarTheme;
}

export const DEFAULT_UI_PREFS: UiPrefs = { theme: "plain" };

export function normalizePrefs(raw: unknown): UiPrefs {
  const r = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return { theme: r.theme === "space" ? "space" : "plain" };
}

export interface FolderNode {
  id: string;
  name: string;
  parentId: string | null;
}

export interface DraftEntry {
  id: string;
  name: string;
  updatedAt: string;
  sop: Sop;
}

export interface VersionEntry {
  id: string;
  version: string;
  label: string;
  note: string;
  createdAt: string;
  sop: Sop;
}

export interface HistoryEntry {
  id: string;
  date: string;
  initials: string;
  text: string;
  time: string;
}

export interface CommentReply {
  id: string;
  initials: string;
  author: string;
  text: string;
  time: string;
}

export interface CommentEntry {
  id: string;
  initials: string;
  author: string;
  target: string;
  text: string;
  date: string;
  replies: CommentReply[];
  resolved?: boolean;
}

export type ShareRole = "Pemilik" | "Dapat menyunting" | "Dapat melihat";

export interface ShareEntry {
  id: string;
  initials: string;
  name: string;
  role: ShareRole;
  /** id akun penerima; pencocokan akses selalu lewat id, bukan nama tampilan */
  accountId?: string;
}

export interface DocRecord {
  id: string;
  title: string;
  /** nomor SOP otomatis; sama di semua draf dan versi, tidak pernah dipakai ulang */
  number: string;
  folderId: string | null;
  updatedAt: string;
  shared: boolean;
  activeDraftId: string;
  drafts: DraftEntry[];
  versions: VersionEntry[];
  history: HistoryEntry[];
  comments: CommentEntry[];
  shares: ShareEntry[];
  ownerId: string;
  /** nama pemilik saat ini, hanya untuk tampilan */
  ownerName: string;
  /** departemen pemilik saat dokumen dibuat; dasar akses baca satu departemen (null = lintas departemen) */
  ownerDepartmentId: string | null;
}

export interface WorkspaceState {
  schemaVersion: number;
  folders: FolderNode[];
  docs: Record<string, DocRecord>;
  config: AppConfig;
  /** penghitung nomor SOP per unit dan tahun; hanya naik */
  counters: Counters;
  /** log audit seluruh dokumen; hanya bertambah (lihat domain/audit.ts) */
  audit: AuditEntry[];
}

export const APPROVAL_STAGES: [string, string][] = [
  ["Draf", "Penyusun"],
  ["Ditinjau", "Pemeriksa · Manager"],
  ["Disetujui", "Pengesah · Direktur"],
  ["Terbit", "Dipublikasikan ke divisi"],
];

const STATUS_STAGE: Record<DocStatus, number> = { draft: 0, review: 1, approved: 2, published: 3, obsolete: 3 };

/** Tahap alur persetujuan. Satu-satunya sumber adalah status SOP; tidak disimpan terpisah. */
export function stageIndexOf(status: DocStatus): number {
  return STATUS_STAGE[status] ?? 0;
}

/** Status dokumen dari draf aktifnya (atau SOP yang sedang terbuka di editor bila diberikan). */
export function docStatusOf(doc: Pick<DocRecord, "drafts" | "activeDraftId" | "versions">, live?: Sop | null): DocStatus {
  const active = live ?? doc.drafts.find((d) => d.id === doc.activeDraftId)?.sop;
  if (active) return active.status;
  /* pembaca versi terbit tidak menerima draf sama sekali; statusnya diambil dari versi yang terbit */
  return doc.versions.some((v) => v.sop.status === "published") ? "published" : "draft";
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "NP";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function nowTime(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}.${String(d.getMinutes()).padStart(2, "0")}`;
}

export function formatRelativeDate(iso: string): string {
  if (!iso) return "baru saja";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return "sekarang";
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return "kemarin";
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" }).format(d);
}

const DEFAULT_FOLDERS: FolderNode[] = [
  { id: "f-kesekretariatan", name: "Kesekretariatan", parentId: null },
  { id: "f-arsip-2025", name: "Arsip 2025", parentId: "f-kesekretariatan" },
  { id: "f-keuangan", name: "Keuangan", parentId: null },
  { id: "f-pelayanan", name: "Pelayanan Publik", parentId: null },
  { id: "f-sdm", name: "SDM", parentId: null },
];

export function emptyWorkspace(): WorkspaceState {
  return {
    schemaVersion: WORKSPACE_VERSION,
    folders: DEFAULT_FOLDERS.map((f) => ({ ...f })),
    docs: {},
    config: defaultConfig(),
    counters: {},
    audit: [],
  };
}

/** Semua nomor SOP yang sudah dipakai di workspace (dokumen, draf, dan versi mana pun). */
export function collectNumbers(ws: WorkspaceState): string[] {
  const out: string[] = [];
  for (const doc of Object.values(ws.docs)) {
    out.push(doc.number);
    for (const d of doc.drafts) out.push(d.sop.meta.number);
    for (const v of doc.versions) out.push(v.sop.meta.number);
  }
  return out.filter((n) => n.trim() !== "");
}

/** Kode, nama, dan folder unit milik akun. Akun lintas departemen memakai kode UMUM. */
export function unitOf(ws: WorkspaceState, account: Account): { code: string; name: string; folderId: string | null } {
  const dept = ws.config.departments.find((d) => d.id === account.departmentId);
  if (!dept) return { code: FALLBACK_UNIT_CODE, name: SHARED_DIVISION_NAME, folderId: null };
  return { code: dept.code, name: dept.name, folderId: dept.folderId ?? null };
}

/** Menambah catatan audit untuk satu dokumen ke log global. */
export function logDoc(
  ws: WorkspaceState,
  docId: string,
  actor: { id: string; name: string },
  kind: AuditKind,
  detail: string,
  at?: string,
  note?: string,
): WorkspaceState {
  const number = ws.docs[docId]?.number ?? "";
  return { ...ws, audit: appendAudit(ws.audit, makeAudit(kind, actor, { docId, number }, detail, at, note)) };
}

/**
 * Mendaftarkan SOP baru: nomor dibagikan saat itu juga (per unit per tahun, tidak pernah dipakai ulang),
 * pemilik adalah akun pembuat, dan nomor bawaan template ditimpa.
 */
export function addNewDoc(
  ws: WorkspaceState,
  sop: Sop,
  account: Account,
  folderId: string | null,
  year: number = new Date().getFullYear(),
): { workspace: WorkspaceState; doc: DocRecord; sop: Sop } {
  const now = new Date().toISOString();
  const unit = unitOf(ws, account);
  const alloc = allocateNumber({
    pattern: ws.config.numberPattern,
    unitCode: unit.code,
    year,
    counters: ws.counters,
    taken: collectNumbers(ws),
  });
  const owner = { accountId: account.id, name: account.name, title: account.title };
  /* pemeriksa dan pengesah terisi otomatis bila hanya ada satu kandidat, supaya penyusun tinggal mengajukan */
  const reviewers = reviewerCandidates(account, allAccounts());
  const approvers = approverCandidates(account, allAccounts());
  const numbered: Sop = {
    ...sop,
    meta: { ...sop.meta, number: alloc.number, unit: sop.meta.unit.trim() ? sop.meta.unit : unit.name },
    approval: {
      ...sop.approval,
      owner,
      ...(!sop.approval.reviewer && reviewers.length === 1 ? { reviewer: toPerson(reviewers[0]) } : {}),
      ...(!sop.approval.approver && approvers.length === 1 ? { approver: toPerson(approvers[0]) } : {}),
    },
  };
  const draftId = uid("dr");
  const initials = initialsOf(account.name);
  const doc: DocRecord = {
    id: sop.id,
    title: numbered.meta.title || "SOP tanpa judul",
    number: alloc.number,
    folderId: folderId ?? unit.folderId ?? ws.folders[0]?.id ?? null,
    updatedAt: now,
    shared: false,
    activeDraftId: draftId,
    drafts: [{ id: draftId, name: `Draf ${numbered.meta.version?.trim() || "1.0"}`, updatedAt: now, sop: numbered }],
    versions: [],
    history: [{ id: uid("hx"), date: "Hari ini", initials, text: `${account.name} membuat SOP ini`, time: nowTime() }],
    comments: [],
    shares: [{ id: "sh-owner", initials, name: account.name, role: "Pemilik", accountId: account.id }],
    ownerId: account.id,
    ownerName: account.name,
    ownerDepartmentId: account.departmentId,
  };
  const withDoc: WorkspaceState = { ...ws, counters: alloc.counters, docs: { ...ws.docs, [sop.id]: doc } };
  return {
    workspace: logDoc(withDoc, sop.id, account, "created", `SOP dibuat dengan nomor ${alloc.number}`, now),
    doc,
    sop: numbered,
  };
}

/**
 * Menyelaraskan SOP yang sedang dibuka dengan catatan dokumen: membuat catatan bila belum ada, dan
 * mengembalikan nomor ke nomor dokumen bila berubah (nomor tidak bisa diketik atau dibawa lewat berkas).
 */
export function ensureDocInWorkspace(
  ws: WorkspaceState,
  sop: Sop,
  account: Account,
  preferredFolderId?: string | null,
): { workspace: WorkspaceState; doc: DocRecord; sop: Sop; changed: boolean } {
  const existing = ws.docs[sop.id];
  if (!existing) {
    const created = addNewDoc(ws, sop, account, preferredFolderId ?? null);
    return { ...created, changed: true };
  }
  const synced: Sop =
    existing.number && sop.meta.number !== existing.number ? { ...sop, meta: { ...sop.meta, number: existing.number } } : sop;
  const title = synced.meta.title || "SOP tanpa judul";
  const active = existing.drafts.find((d) => d.id === existing.activeDraftId);
  if (existing.title === title && active?.sop === synced) {
    return { workspace: ws, doc: existing, sop: synced, changed: false };
  }
  const now = new Date().toISOString();
  const doc: DocRecord = {
    ...existing,
    title,
    updatedAt: now,
    drafts: existing.drafts.map((d) => (d.id === existing.activeDraftId ? { ...d, updatedAt: now, sop: synced } : d)),
  };
  return { workspace: { ...ws, docs: { ...ws.docs, [sop.id]: doc } }, doc, sop: synced, changed: true };
}

export function createBlankSop(): Sop {
  return createEmptySop(uid("sop"));
}
