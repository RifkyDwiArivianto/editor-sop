import { initialsOf, logDoc, type DocRecord, type WorkspaceState } from "@/store/workspace";
import type { PublicAccount } from "./accounts";

/** SOP yang pemiliknya sudah tidak punya akun aktif ("yatim") dan bisa dialihkan admin. */
export interface OrphanDoc { id: string; number: string; title: string; status: string; blocked: boolean }
export interface OrphanGroup { ownerId: string; ownerName: string; docs: OrphanDoc[] }

const IN_PROCESS = new Set(["review", "approved"]);

/** Sedang diperiksa atau menunggu pengesahan: ada cap penyusun di dokumen, jadi belum boleh dialihkan. */
const inProcess = (doc: DocRecord) => doc.drafts.some((d) => IN_PROCESS.has(d.sop.status));

const describe = (doc: DocRecord): OrphanDoc => ({
  id: doc.id,
  number: doc.number,
  title: doc.title,
  status: doc.drafts.find((d) => d.id === doc.activeDraftId)?.sop.status ?? "draft",
  blocked: inProcess(doc),
});

export function findOrphans(ws: WorkspaceState, activeIds: ReadonlySet<string>): OrphanGroup[] {
  const groups = new Map<string, OrphanGroup>();
  for (const doc of Object.values(ws.docs)) {
    if (activeIds.has(doc.ownerId)) continue;
    const group = groups.get(doc.ownerId) ?? { ownerId: doc.ownerId, ownerName: doc.ownerName, docs: [] };
    group.docs.push(describe(doc));
    groups.set(doc.ownerId, group);
  }
  return [...groups.values()];
}

export type TransferOutcome =
  | { ok: true; workspace: WorkspaceState; moved: OrphanDoc[]; skipped: OrphanDoc[] }
  | { ok: false; error: string };

/**
 * Mengalihkan semua SOP milik akun yatim `fromId` ke `to`.
 * - Dokumen: pemilik baru, daftar berbagi disesuaikan, dan stempel penyusun di draf (belum ditandatangani) ikut berganti.
 * - SOP terbit/tidak berlaku, versi, dan cap lama tidak disentuh: nama penyusun lama tetap tercatat sebagai riwayat.
 * - SOP yang sedang diperiksa/menunggu pengesahan dilewati (`skipped`): putuskan atau tolak dulu, lalu alihkan lagi.
 */
export function transferOrphans(
  ws: WorkspaceState,
  fromId: string,
  to: PublicAccount,
  admin: PublicAccount,
  activeIds: ReadonlySet<string>,
  now = new Date().toISOString(),
): TransferOutcome {
  if (activeIds.has(fromId)) return { ok: false, error: "Akun asal masih aktif; hanya SOP milik akun nonaktif yang bisa dialihkan." };
  if (fromId === to.id) return { ok: false, error: "Pemilik baru harus akun lain." };
  const stamp = { accountId: to.id, name: to.name, title: to.title };
  const moved: OrphanDoc[] = [];
  const skipped: OrphanDoc[] = [];
  let next = ws;
  for (const doc of Object.values(ws.docs)) {
    if (doc.ownerId !== fromId) continue;
    if (inProcess(doc)) {
      skipped.push(describe(doc));
      continue;
    }
    const shares = [
      { id: "sh-owner", initials: initialsOf(to.name), name: to.name, role: "Pemilik" as const, accountId: to.id },
      ...doc.shares.filter((s) => s.role !== "Pemilik" && s.accountId !== to.id),
    ];
    const updated: DocRecord = {
      ...doc,
      ownerId: to.id,
      ownerName: to.name,
      ownerDepartmentId: to.departmentId,
      shares,
      shared: shares.some((s) => s.role !== "Pemilik"),
      updatedAt: now,
      drafts: doc.drafts.map((d) => (d.sop.status === "draft" ? { ...d, sop: { ...d.sop, approval: { ...d.sop.approval, owner: stamp } } } : d)),
    };
    next = logDoc({ ...next, docs: { ...next.docs, [doc.id]: updated } }, doc.id, admin, "owner-transferred", `Kepemilikan dialihkan dari ${doc.ownerName} ke ${to.name} oleh admin`, now);
    moved.push(describe(updated));
  }
  return { ok: true, workspace: next, moved, skipped };
}

export interface ShareCleanup { workspace: WorkspaceState; removed: string[]; kept: string[] }

/**
 * Saat akun dinonaktifkan: cabut izin timnya (Dapat menyunting/melihat) di SOP milik orang lain.
 * Dilewati bila akun itu pemeriksa/pengesah yang sedang ditunggu di SOP berstatus review/approved (izinnya diperlukan sampai SOP diselesaikan);
 * yang dilewati ditandai "nonaktif" di Tim & Akses. SOP milik akun itu sendiri ditangani lewat alih kepemilikan.
 */
export function revokeSharesOf(ws: WorkspaceState, accountId: string, admin: PublicAccount, now = new Date().toISOString()): ShareCleanup {
  const removed: string[] = [];
  const kept: string[] = [];
  let next = ws;
  for (const doc of Object.values(ws.docs)) {
    if (doc.ownerId === accountId) continue;
    const held = doc.shares.filter((s) => s.role !== "Pemilik" && s.accountId === accountId);
    if (held.length === 0) continue;
    const waiting = doc.drafts.some(
      (d) => IN_PROCESS.has(d.sop.status) && (d.sop.approval.reviewer?.accountId === accountId || d.sop.approval.approver?.accountId === accountId),
    );
    if (waiting) {
      kept.push(doc.id);
      continue;
    }
    const shares = doc.shares.filter((s) => !(s.role !== "Pemilik" && s.accountId === accountId));
    next = { ...next, docs: { ...next.docs, [doc.id]: { ...doc, shares, shared: shares.some((s) => s.role !== "Pemilik"), updatedAt: now } } };
    for (const share of held) next = logDoc(next, doc.id, admin, "share-revoked", `Izin ${share.name} dicabut karena akun dinonaktifkan`, now);
    removed.push(doc.id);
  }
  return { workspace: next, removed, kept };
}
