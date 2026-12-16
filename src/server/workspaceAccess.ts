import { accessOf, workspaceForAccount } from "@/store/access";
import type { DocRecord, WorkspaceState } from "@/store/workspace";
import { migrateWorkspace } from "@/store/workspaceLogic";
import type { PublicAccount } from "./accounts";
import { canCreateSop } from "@/domain/accounts";
import { lifecycleError } from "./lifecycle";

const NO_CREATE = "Direktur dan admin tidak membuat SOP.";

export type UpdateResult =
  | { ok: true; workspace: WorkspaceState }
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

/** dicatat hanya oleh /api/approval */
const APPROVAL_AUDIT_KINDS = new Set(["submitted", "approved", "rejected", "withdrawn", "published", "obsolete"]);

const NON_OWNER_LOCKED_FIELDS: readonly (keyof DocRecord)[] = [
  "number",
  "shared",
  "shares",
  "ownerId",
  "ownerName",
  "ownerDepartmentId",
];

function changedAny(a: DocRecord, b: DocRecord, fields: readonly (keyof DocRecord)[]): boolean {
  return fields.some((field) => !same(a[field], b[field]));
}

/** Klien hanya boleh mencatat kejadian atas namanya sendiri, dan bukan kejadian persetujuan. */
function ownAudit(entries: WorkspaceState["audit"], account: PublicAccount): WorkspaceState["audit"] {
  return entries
    .filter((e) => !APPROVAL_AUDIT_KINDS.has(e.kind) && (e.actorId === account.id || (e.actorId === "" && e.kind === "number-assigned")))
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
    return { ok: true, workspace: { ...incomingWs, audit: ownAudit(incomingWs.audit, account) } };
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

  const counters = { ...serverWs.counters };
  for (const [k, v] of Object.entries(incomingWs.counters)) {
    counters[k] = Math.max(v, counters[k] ?? 0);
  }

  const knownAudit = new Set(serverWs.audit.map((e) => e.id));
  const audit = [...serverWs.audit, ...ownAudit(incomingWs.audit, account).filter((e) => !knownAudit.has(e.id) && e.docId in nextDocs)];

  /* folder hanya bertambah; mengubah atau menghapus folder dan mengubah config belum punya tampilan, jadi tidak dilayani */
  const knownFolderIds = new Set(serverWs.folders.map((f) => f.id));
  const folders = [...serverWs.folders, ...incomingWs.folders.filter((f) => !knownFolderIds.has(f.id))];
  const config = serverWs.config;

  return {
    ok: true,
    workspace: { ...serverWs, docs: nextDocs, counters, audit, folders, config },
  };
}
