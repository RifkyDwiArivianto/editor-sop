import { canCreateSop, type Account } from "@/domain/accounts";
import type { Sop } from "@/domain/sop";
import type { DocRecord, ShareRole, WorkspaceState } from "./workspace";

/** Peran akun pada dokumen, dihitung dari id (bukan nama) dan tidak pernah disimpan. null = tidak punya akses. */
export function myRoleOf(doc: DocRecord, accountId: string): ShareRole | null {
  if (!accountId) return null;
  if (doc.ownerId === accountId) return "Pemilik";
  const share = doc.shares.find((s) => s.accountId === accountId && s.role !== "Pemilik");
  return share ? share.role : null;
}

/** Yang diperlukan untuk menentukan akses baca: id, peran jabatan, dan departemen. */
export type Viewer = Pick<Account, "id" | "role" | "departmentId" | "isAdmin">;

/**
 * Cara akun mendapat akses ke dokumen:
 * - explicit: pemilik, dibagikan, atau ditugaskan sebagai pemeriksa/pengesah (peran Pemilik/menyunting/lihat);
 * - supervisor: admin membaca semua dokumen; kepala bagian membaca semua dokumen departemennya, apa pun statusnya;
 * - published: satu departemen (dan kepala divisi) membaca versi TERBIT. Draf yang sedang disusun tidak ikut terbuka.
 * Yang bukan explicit selalu hanya-baca.
 */
export type AccessLevel = "explicit" | "supervisor" | "published";

export function accessOf(doc: DocRecord, viewer: Viewer): { role: ShareRole; level: AccessLevel } | null {
  const explicit = myRoleOf(doc, viewer.id);
  if (explicit) return { role: explicit, level: "explicit" };
  if (!viewer.id) return null;
  const sameDept = !!viewer.departmentId && viewer.departmentId === doc.ownerDepartmentId;
  if (viewer.isAdmin || (viewer.role === "kepala-bagian" && sameDept)) return { role: "Dapat melihat", level: "supervisor" };
  if (doc.versions.some((v) => v.sop.status === "published") && (sameDept || viewer.role === "kepala-divisi")) {
    return { role: "Dapat melihat", level: "published" };
  }
  return null;
}

/** Isi versi terbit terbaru, yang dibaca orang yang hanya punya akses "published". */
export const publishedSopOf = (doc: DocRecord) => doc.versions.find((v) => v.sop.status === "published")?.sop;

/** Dokumen yang boleh dilihat akun (termasuk akses baca departemen). */
export function visibleDocs(ws: WorkspaceState, viewer: Viewer): DocRecord[] {
  return Object.values(ws.docs).filter((d) => accessOf(d, viewer) !== null);
}

/** Salinan workspace yang hanya berisi apa yang boleh dilihat akun (dokumen dan log audit-nya). */
export function workspaceForAccount(ws: WorkspaceState, viewer: Viewer): WorkspaceState {
  const docs = Object.fromEntries(
    visibleDocs(ws, viewer).map((d) => {
      const access = accessOf(d, viewer);
      // Pembaca level "published" hanya boleh menerima versi terbit, bukan draf yang sedang disusun.
      const redacted = access?.level === "published" ? { ...d, activeDraftId: "", drafts: [] } : d;
      return [d.id, redacted];
    }),
  );
  return { ...ws, docs, audit: ws.audit.filter((e) => e.docId in docs) };
}

export interface EditContext {
  account: Account | null;
  doc: DocRecord | null;
  sop: Sop | null;
  /** layar HP: hanya mode baca */
  mobile?: boolean;
}

/**
 * Satu-satunya aturan kapan isi SOP tidak boleh diubah: belum login, bukan Draf (status mengalahkan izin Bagikan),
 * hanya punya izin lihat atau tidak punya akses, atau layar HP.
 */
export function isReadOnly({ account, doc, sop, mobile }: EditContext): boolean {
  if (!account || !doc || !sop || mobile) return true;
  if (sop.status !== "draft") return true;
  const role = myRoleOf(doc, account.id);
  return role === null || role === "Dapat melihat";
}

export const canShare = (doc: DocRecord | null, account: Account | null): boolean =>
  !!doc && !!account && doc.ownerId === account.id;

/** Akun yang sedang ditunggu keputusannya pada dokumen ini, atau null bila tidak ada keputusan tertunda. */
export function pendingDecisionBy(doc: DocRecord): { accountId: string; name: string; stage: "review" | "approval" } | null {
  const sop = doc.drafts.find((d) => d.id === doc.activeDraftId)?.sop;
  if (!sop) return null;
  const who = sop.status === "review" ? sop.approval.reviewer : sop.status === "approved" ? sop.approval.approver : undefined;
  return who?.accountId ? { accountId: who.accountId, name: who.name, stage: sop.status === "review" ? "review" : "approval" } : null;
}

/** Dokumen yang menunggu keputusan akun ini (sebagai pemeriksa atau pengesah), terbaru di depan. */
export function awaitingDecision(ws: WorkspaceState, accountId: string): DocRecord[] {
  return Object.values(ws.docs)
    .filter((d) => pendingDecisionBy(d)?.accountId === accountId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/**
 * Dokumen yang dibuka setelah masuk. Id terakhir dipakai hanya bila masih boleh diakses akun ini (akses bisa
 * dicabut, atau akun diganti); selain itu: yang menunggu keputusan akun, lalu yang terakhir diubah, lalu null (SOP baru).
 */
export function pickStartDoc(ws: WorkspaceState, viewer: Viewer, lastId?: string | null): string | null {
  /* id yang tidak ada di workspace berarti aksesnya sudah dicabut (server menyaringnya) atau dokumennya dihapus */
  if (lastId) {
    const doc = ws.docs[lastId];
    if (doc && accessOf(doc, viewer) !== null) return lastId;
  }
  const waiting = awaitingDecision(ws, viewer.id)[0];
  if (waiting) return waiting.id;
  /* dokumen pertama yang dibuka adalah milik atau tugas sendiri, bukan bacaan departemen */
  const recent = Object.values(ws.docs)
    .filter((d) => myRoleOf(d, viewer.id) !== null)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  if (recent) return recent.id;
  /* yang tidak menyusun SOP (Direktur, admin) membuka bacaan terbaru */
  return !canCreateSop(viewer) ? (visibleDocs(ws, viewer).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]?.id ?? null) : null;
}
