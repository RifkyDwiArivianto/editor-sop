import { listAccounts, type PublicAccount } from "./accounts";
import { rebindPendingDeciders } from "./rebind";
import { revokeSharesOf } from "./transfer";
import { readWorkspace, writeWorkspace } from "./workspace";
import { migrateWorkspace } from "@/store/workspaceLogic";

export interface ReconcileSummary { sharesRemovedFrom: number; sharesKept: number; deciderReplaced: number; waitingForReplacement: number }
const NONE: ReconcileSummary = { sharesRemovedFrom: 0, sharesKept: 0, deciderReplaced: 0, waitingForReplacement: 0 };

/**
 * Merapikan SOP setelah daftar akun berubah (akun dinonaktifkan atau dibuat), dalam satu penulisan:
 * 1) bila `deactivatedId` diberikan: cabut izin tim akun itu di SOP orang lain;
 * 2) alihkan tahap pemeriksaan/pengesahan yang menunggu akun nonaktif ke pengganti berjabatan sama bila tepat satu.
 * Best-effort: gagal di sini tidak membatalkan perubahan akunnya; jalan lagi pada perubahan akun berikutnya.
 */
export async function reconcileAfterAccountChange(admin: PublicAccount, deactivatedId?: string): Promise<ReconcileSummary> {
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const current = await readWorkspace();
      if (!current.workspace) return NONE;
      let ws = migrateWorkspace(current.workspace);
      const summary = { ...NONE };
      if (deactivatedId) {
        const shares = revokeSharesOf(ws, deactivatedId, admin);
        ws = shares.workspace;
        summary.sharesRemovedFrom = shares.removed.length;
        summary.sharesKept = shares.kept.length;
      }
      const rebind = rebindPendingDeciders(ws, await listAccounts(), admin);
      ws = rebind.workspace;
      summary.deciderReplaced = rebind.rebound.length;
      summary.waitingForReplacement = rebind.waiting.length;
      if (summary.sharesRemovedFrom === 0 && summary.deciderReplaced === 0) return summary;
      if (await writeWorkspace(JSON.stringify(ws), current.revision)) return summary;
    }
  } catch {
    /* ditinjau lagi pada perubahan akun berikutnya; penanda "nonaktif" tetap terlihat di Tim & Akses */
  }
  return NONE;
}
