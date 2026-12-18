import { approverCandidates, reviewerCandidates, toPerson, type Account } from "@/domain/accounts";
import { uid } from "@/domain/sop";
import { initialsOf, logDoc, type DocRecord, type WorkspaceState } from "@/store/workspace";

export interface Rebound { docId: string; stage: "review" | "approval"; from: string; to: string }
export interface RebindResult { workspace: WorkspaceState; rebound: Rebound[]; waiting: string[] }

const STAGE_LABEL = { review: "Pemeriksa", approval: "Pengesah" } as const;

/**
 * SOP yang sedang menunggu pemeriksa/pengesah yang akunnya sudah nonaktif tidak boleh diputuskan peran lain: harus menunggu
 * pengganti dengan jabatan yang sama (Manager di departemen pemilik SOP untuk pemeriksaan; Direktur untuk pengesahan).
 * Begitu tepat satu pengganti aktif ada, tahap itu dialihkan ke pengganti tersebut (nama di dokumen, izin lihat, dan antrean keputusan ikut).
 * Bila belum ada atau ada lebih dari satu kandidat, SOP tetap menunggu (`waiting`): tidak ada yang dipilihkan sepihak.
 */
export function rebindPendingDeciders(ws: WorkspaceState, active: Account[], actor: Account, now = new Date().toISOString()): RebindResult {
  const activeIds = new Set(active.map((a) => a.id));
  const rebound: Rebound[] = [];
  const waiting: string[] = [];
  let next = ws;

  for (const doc of Object.values(ws.docs)) {
    const draft = doc.drafts.find((d) => d.id === doc.activeDraftId);
    const sop = draft?.sop;
    if (!draft || !sop || (sop.status !== "review" && sop.status !== "approved")) continue;
    const stage = sop.status === "review" ? "review" : "approval";
    const assigned = stage === "review" ? sop.approval.reviewer : sop.approval.approver;
    if (!assigned?.accountId || activeIds.has(assigned.accountId)) continue;

    const owner = { id: doc.ownerId, name: doc.ownerName, title: "", role: "staf", departmentId: doc.ownerDepartmentId } as Account;
    const otherStageId = (stage === "review" ? sop.approval.approver : sop.approval.reviewer)?.accountId;
    const candidates = (stage === "review" ? reviewerCandidates(owner, active) : approverCandidates(owner, active)).filter((a) => a.id !== otherStageId);
    if (candidates.length !== 1) {
      waiting.push(doc.id);
      continue;
    }
    const replacement = candidates[0];
    const approval = { ...sop.approval, [stage === "review" ? "reviewer" : "approver"]: toPerson(replacement) };
    const keptShares = doc.shares.filter((s) => !(s.role !== "Pemilik" && s.accountId === assigned.accountId));
    const hasAccess = doc.ownerId === replacement.id || keptShares.some((s) => s.accountId === replacement.id);
    const shares = hasAccess
      ? keptShares
      : [...keptShares, { id: uid("sh"), initials: initialsOf(replacement.name), name: replacement.name, role: "Dapat melihat" as const, accountId: replacement.id }];
    const updated: DocRecord = {
      ...doc,
      shares,
      shared: shares.some((s) => s.role !== "Pemilik"),
      updatedAt: now,
      drafts: doc.drafts.map((d) => (d.id === draft.id ? { ...d, sop: { ...d.sop, approval } } : d)),
    };
    next = logDoc(
      { ...next, docs: { ...next.docs, [doc.id]: updated } },
      doc.id,
      actor,
      "decider-replaced",
      `${STAGE_LABEL[stage]} ${assigned.name} sudah nonaktif; tahap ini dialihkan ke ${replacement.name}`,
      now,
    );
    rebound.push({ docId: doc.id, stage, from: assigned.name, to: replacement.name });
  }
  return { workspace: next, rebound, waiting };
}
