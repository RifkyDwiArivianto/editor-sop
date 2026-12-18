import { accessOf, workspaceForAccount } from "@/store/access";
import { allocateNumber } from "@/domain/numbering";
import type { AuditEntry } from "@/domain/audit";
import type { Sop } from "@/domain/sop";
import { collectNumbers, unitOf, type DocRecord, type WorkspaceState } from "@/store/workspace";
import { migrateWorkspace } from "@/store/workspaceLogic";
import type { PublicAccount } from "./accounts";
import { canCreateSop } from "@/domain/accounts";
import { lifecycleError } from "./lifecycle";

const NO_CREATE = "Direktur dan admin tidak membuat SOP.";

export type UpdateResult =
  /** adjusted: server memberi nomor yang berbeda dari usulan klien, jadi klien perlu menarik keadaan terbaru */
  | { ok: true; workspace: WorkspaceState; adjusted?: boolean }
  | { ok: false; status: 403; error: string };

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

const VIEW_ONLY_LOCKED_FIELDS: readonly (keyof DocRecord)[] = [
  "title",
  "number",
  "folderId",
  "shared",
  "activeDraftId",
  "drafts",
  "versions",
  "shares",
  "ownerId",
  "ownerName",
  "ownerDepartmentId",
];

/** dicatat hanya oleh server (/api/approval dan /api/orphans), tidak dipercaya dari klien */
const APPROVAL_AUDIT_KINDS = new Set(["submitted", "approved", "rejected", "withdrawn", "published", "obsolete", "owner-transferred", "decider-replaced"]);

const NON_OWNER_LOCKED_FIELDS: readonly (keyof DocRecord)[] = [
  "number",
  "folderId",
  "shared",
  "shares",
  "ownerId",
  "ownerName",
  "ownerDepartmentId",
];

const normNumber = (n: string) => n.trim().toLowerCase();

/** Mengganti nomor `from` menjadi `to` di dokumen, semua drafnya, dan semua versinya. */
function withNumber(doc: DocRecord, from: string, to: string): DocRecord {
  const fill = (s: Sop): Sop => (s.meta.number.trim() === from ? { ...s, meta: { ...s.meta, number: to } } : s);
  return {
    ...doc,
    number: to,
    drafts: doc.drafts.map((d) => ({ ...d, sop: fill(d.sop) })),
    versions: doc.versions.map((v) => ({ ...v, sop: fill(v.sop) })),
  };
}

/** Riwayat hanya boleh bertambah di depan (entri baru), tidak boleh diubah atau dihapus. */
function historyOnlyGrew(server: DocRecord, candidate: DocRecord): boolean {
  const offset = candidate.history.length - server.history.length;
  return offset >= 0 && server.history.every((entry, i) => same(entry, candidate.history[offset + i]));
}

function changedAny(a: DocRecord, b: DocRecord, fields: readonly (keyof DocRecord)[]): boolean {
  return fields.some((field) => !same(a[field], b[field]));
}

/** Klien hanya boleh mencatat kejadian atas namanya sendiri, dan bukan kejadian persetujuan. */
function ownAudit(
  entries: WorkspaceState["audit"],
  account: PublicAccount,
  nextDocs: Record<string, DocRecord>,
  serverDocs: Record<string, DocRecord>,
): WorkspaceState["audit"] {
  /* "number-assigned" dicatat sistem (tanpa pelaku), jadi hanya dipercaya bila nomor itu memang baru diberikan pada pembaruan ini */
  const numberReallyAssigned = (e: WorkspaceState["audit"][number]) =>
    e.kind === "number-assigned" && e.actorId === "" && (serverDocs[e.docId]?.number ?? "") === "" && nextDocs[e.docId]?.number === e.number && e.number !== "";
  return entries
    .filter((e) => !APPROVAL_AUDIT_KINDS.has(e.kind) && (e.actorId === account.id || numberReallyAssigned(e)))
    .map((e) => (e.actorId === account.id ? { ...e, actor: account.name } : e));
}

/** Menyaring workspace mentah dari database agar hanya memuat dokumen dan draf yang boleh dibaca akun. */
export function filterWorkspaceForAccount(rawWorkspace: unknown, account: PublicAccount): WorkspaceState | null {
  if (!rawWorkspace) return null;
  return workspaceForAccount(migrateWorkspace(rawWorkspace), account);
}

/**
 * Memvalidasi dan menggabungkan perubahan workspace dari klien di atas keadaan server saat ini.
 * Dokumen yang tidak bisa dilihat akun selalu dipertahankan; menghapus SOP, mengubah folder lama, dan mengubah config tidak diizinkan untuk siapa pun.
 */
export function applyWorkspaceUpdate(
  rawServerWorkspace: unknown,
  rawIncomingWorkspace: unknown,
  account: PublicAccount,
): UpdateResult {
  const incomingWs = migrateWorkspace(rawIncomingWorkspace, account);

  if (!rawServerWorkspace) {
    if (!canCreateSop(account) && Object.keys(incomingWs.docs).length > 0) return { ok: false, status: 403, error: NO_CREATE };
    for (const doc of Object.values(incomingWs.docs)) {
      if (doc.ownerId !== account.id) {
        return { ok: false, status: 403, error: "Tidak memiliki izin untuk membuat SOP atas nama pengguna lain." };
      }
    }
    for (const doc of Object.values(incomingWs.docs)) {
      const error = lifecycleError(null, doc);
      if (error) return { ok: false, status: 403, error };
    }
    return { ok: true, workspace: { ...incomingWs, audit: ownAudit(incomingWs.audit, account, incomingWs.docs, {}) } };
  }

  const serverWs = migrateWorkspace(rawServerWorkspace);
  const nextDocs: Record<string, DocRecord> = {};

  for (const [id, serverDoc] of Object.entries(serverWs.docs)) {
    const access = accessOf(serverDoc, account);
    if (!(id in incomingWs.docs)) {
      if (access === null) {
        nextDocs[id] = serverDoc;
        continue;
      }
      /* belum ada fitur hapus SOP (untuk siapa pun, termasuk admin): tidak ada tampilan dan tidak ada jejak audit untuknya */
      return { ok: false, status: 403, error: "SOP tidak bisa dihapus dari aplikasi." };
    }

    const incomingDoc = incomingWs.docs[id];
    if (access === null) return { ok: false, status: 403, error: "Tidak memiliki akses ke SOP ini." };
    const candidate: DocRecord =
      access.level === "published"
        ? { ...incomingDoc, activeDraftId: serverDoc.activeDraftId, drafts: serverDoc.drafts }
        : incomingDoc;

    const isOwner = access.role === "Pemilik";
    const isEditor = access.role === "Dapat menyunting";

    if (access.level === "published" || (!isOwner && !isEditor)) {
      if (changedAny(serverDoc, candidate, VIEW_ONLY_LOCKED_FIELDS)) {
        return { ok: false, status: 403, error: "Tidak memiliki izin untuk mengubah isi SOP ini." };
      }
    } else if (!isOwner) {
      if (changedAny(serverDoc, candidate, NON_OWNER_LOCKED_FIELDS)) {
        return { ok: false, status: 403, error: "Hanya pemilik yang dapat mengubah kepemilikan atau izin bagikan SOP." };
      }
    } else if (candidate.ownerId !== serverDoc.ownerId) {
      return { ok: false, status: 403, error: "Tidak memiliki izin untuk memindahkan kepemilikan SOP." };
    }

    if (serverDoc.number !== "" && candidate.number !== serverDoc.number) {
      return { ok: false, status: 403, error: "Nomor SOP yang sudah diberikan tidak bisa diubah." };
    }
    if (!historyOnlyGrew(serverDoc, candidate)) {
      return { ok: false, status: 403, error: "Riwayat SOP hanya boleh bertambah, tidak boleh diubah atau dihapus." };
    }

    const error = lifecycleError(serverDoc, candidate);
    if (error) return { ok: false, status: 403, error };
    nextDocs[id] = candidate;
  }

  for (const [id, incomingDoc] of Object.entries(incomingWs.docs)) {
    if (id in serverWs.docs) continue;
    if (!canCreateSop(account)) return { ok: false, status: 403, error: NO_CREATE };
    if (incomingDoc.ownerId !== account.id) {
      return { ok: false, status: 403, error: "Tidak memiliki izin untuk membuat SOP atas nama pengguna lain." };
    }
    const error = lifecycleError(null, incomingDoc);
    if (error) return { ok: false, status: 403, error };
    nextDocs[id] = incomingDoc;
  }

  let counters = { ...serverWs.counters };
  for (const [k, v] of Object.entries(incomingWs.counters)) {
    counters[k] = Math.max(v, counters[k] ?? 0);
  }

  /*
   * Server pemberi nomor terakhir: nomor dari klien hanya usulan. SOP milik akun ini yang belum bernomor di server (baru dibuat)
   * diperiksa terhadap semua nomor yang sudah dipakai, termasuk SOP departemen lain yang tidak terlihat klien. Bila kosong
   * atau bentrok (dua penyusun membuat SOP bersamaan), server memberi nomor berikutnya dan menulisnya di dokumen, draf, dan versinya.
   */
  const taken = new Set(collectNumbers(serverWs).map(normNumber));
  const renumbered: Record<string, { from: string; to: string }> = {};
  for (const [id, doc] of Object.entries(nextDocs)) {
    if ((serverWs.docs[id]?.number ?? "") !== "" || doc.ownerId !== account.id) continue;
    const proposed = doc.number.trim();
    if (proposed && !taken.has(normNumber(proposed))) {
      taken.add(normNumber(proposed));
      continue;
    }
    const alloc = allocateNumber({ pattern: serverWs.config.numberPattern, unitCode: unitOf(serverWs, account).code, year: new Date().getFullYear(), counters, taken });
    counters = alloc.counters;
    taken.add(normNumber(alloc.number));
    renumbered[id] = { from: proposed, to: alloc.number };
    nextDocs[id] = withNumber(doc, proposed, alloc.number);
  }
  const remapAudit = (e: AuditEntry): AuditEntry => {
    const change = renumbered[e.docId];
    return change && e.number === change.from ? { ...e, number: change.to } : e;
  };

  const knownAudit = new Set(serverWs.audit.map((e) => e.id));
  const audit = [...serverWs.audit, ...ownAudit(incomingWs.audit.map(remapAudit), account, nextDocs, serverWs.docs).filter((e) => !knownAudit.has(e.id) && e.docId in nextDocs)];

  /* folder hanya bertambah; mengubah atau menghapus folder dan mengubah config belum punya tampilan, jadi tidak dilayani */
  const knownFolderIds = new Set(serverWs.folders.map((f) => f.id));
  const folders = [...serverWs.folders, ...incomingWs.folders.filter((f) => !knownFolderIds.has(f.id))];
  const config = serverWs.config;

  return {
    ok: true,
    workspace: { ...serverWs, docs: nextDocs, counters, audit, folders, config },
    ...(Object.keys(renumbered).length > 0 ? { adjusted: true } : {}),
  };
}
