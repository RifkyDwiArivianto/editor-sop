import { setAccountDirectory, type Account } from "@/domain/accounts";
import { accessOf, workspaceForAccount } from "@/store/access";
import { decide, submitForReview, withdraw } from "@/store/docActions";
import type { WorkspaceState } from "@/store/workspace";
import { migrateWorkspace } from "@/store/workspaceLogic";

export const APPROVAL_ACTIONS = ["submit", "withdraw", "approve", "reject"] as const;
export type ApprovalAction = (typeof APPROVAL_ACTIONS)[number];

export interface ApprovalInput {
  docId: string;
  action: ApprovalAction;
  reason: string;
  /** waktu pengajuan yang dilihat pemberi keputusan; mencegah menyetujui isi yang belum pernah dibaca */
  seenSubmittedAt: string | null;
  /** tanda tangan akun pelaku, dibaca server dari database; klien tidak bisa mengirimnya */
  signature?: string | null;
}

export type ApprovalOutcome =
  | { ok: true; workspace: WorkspaceState; notice: string }
  | { ok: false; status: 404 | 409 | 422; error: string };

/** Menjalankan satu aksi persetujuan terhadap isi yang tersimpan di server, bukan kiriman klien. */
export function runApprovalAction(raw: unknown, actor: Account, accounts: Account[], input: ApprovalInput): ApprovalOutcome {
  setAccountDirectory(accounts);
  const ws = migrateWorkspace(raw);
  const doc = ws.docs[input.docId];
  const sop = doc?.drafts.find((d) => d.id === doc.activeDraftId)?.sop;
  if (!doc || !sop || !accessOf(doc, actor)) return { ok: false, status: 404, error: "SOP tidak ditemukan." };
  const deciding = input.action === "approve" || input.action === "reject";
  if (deciding && (sop.approval.submittedAt ?? null) !== input.seenSubmittedAt) {
    return { ok: false, status: 409, error: "Pengajuan sudah berubah sejak Anda membukanya. Muat ulang halaman lalu periksa lagi." };
  }
  if (deciding && actor.isAdmin) return { ok: false, status: 422, error: "Admin tidak ikut memeriksa atau mengesahkan SOP." };
  if (input.action === "approve" && !input.signature) {
    return { ok: false, status: 422, error: "Buat tanda tangan Anda dulu di Pengaturan > Akun, lalu setujui lagi." };
  }
  const ctx = { ws, sop, actor, signature: input.signature };
  const result =
    input.action === "submit" ? submitForReview(ctx)
    : input.action === "withdraw" ? withdraw(ctx)
    : decide(ctx, input.action, input.reason);
  return result.ok ? { ok: true, workspace: result.workspace, notice: result.notice } : { ok: false, status: 422, error: result.error };
}

/** Balasan untuk klien: hanya yang boleh dilihat akun. */
export const visibleTo = (ws: WorkspaceState, actor: Account) => workspaceForAccount(ws, actor);
