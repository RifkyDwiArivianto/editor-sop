import { describe, expect, it } from "vitest";
import { approverCandidates, canCreateSop, reviewerCandidates, SAMPLE_ACCOUNTS } from "@/domain/accounts";
import { pickStartDoc, workspaceForAccount } from "@/store/access";
import { readySop } from "@/domain/testing";
import type { Sop } from "@/domain/sop";
import * as act from "@/store/docActions";
import { addNewDoc, emptyWorkspace, type DocRecord, type WorkspaceState } from "@/store/workspace";
import { instantiate, TEMPLATES } from "@/templates";
import { runApprovalAction, type ApprovalAction } from "./approval";
import type { PublicAccount } from "./accounts";
import { applyWorkspaceUpdate } from "./workspaceAccess";

const [rina, hendra, , , bambang] = SAMPLE_ACCOUNTS.map((a): PublicAccount => ({ ...a, email: `${a.id}@x.id`, isAdmin: false }));
const who = (a: PublicAccount) => ({ accountId: a.id, name: a.name, title: a.title });

const start = () => addNewDoc(emptyWorkspace(), readySop("d1", who(rina), who(hendra), who(bambang)), rina, null, 2026).workspace;
const active = (ws: WorkspaceState) => ws.docs.d1.drafts.find((d) => d.id === ws.docs.d1.activeDraftId)!.sop;
const SIGNATURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const run = (ws: WorkspaceState, actor: PublicAccount, action: ApprovalAction, seen = active(ws).approval.submittedAt ?? null, signature: string | null = SIGNATURE) =>
  runApprovalAction(ws, actor, SAMPLE_ACCOUNTS, { docId: "d1", action, reason: "perlu diperbaiki", seenSubmittedAt: seen, signature });
const must = (ws: WorkspaceState, actor: PublicAccount, action: ApprovalAction) => {
  const r = run(ws, actor, action);
  if (!r.ok) throw new Error(r.error);
  return r.workspace;
};
const publish = () => must(must(must(start(), rina, "submit"), hendra, "approve"), bambang, "approve");
const patchDoc = (ws: WorkspaceState, fn: (d: DocRecord) => DocRecord): WorkspaceState => ({ ...ws, docs: { d1: fn(ws.docs.d1) } });
const patchSop = (ws: WorkspaceState, fn: (s: Sop) => Sop) =>
  patchDoc(ws, (d) => ({ ...d, drafts: d.drafts.map((x) => (x.id === d.activeDraftId ? { ...x, sop: fn(x.sop) } : x)) }));
const put = (server: WorkspaceState, incoming: WorkspaceState, actor = rina) => applyWorkspaceUpdate(server, incoming, actor);

describe("persetujuan di server", () => {
  it("ajukan → tinjau → sahkan menghasilkan SOP terbit", () => {
    expect(active(publish()).status).toBe("published");
  });
  it("hanya akun yang ditugaskan yang bisa memutuskan, dan harus atas pengajuan yang ia lihat", () => {
    const review = must(start(), rina, "submit");
    expect(run(review, rina, "approve").ok).toBe(false);
    expect(run(review, bambang, "approve").ok).toBe(false);
    expect(run(review, hendra, "approve", "2000-01-01T00:00:00.000Z")).toMatchObject({ ok: false, status: 409 });
  });
});

describe("PUT tidak bisa melompati persetujuan", () => {
  it("menolak pemilik yang menerbitkan sendiri", () => {
    const ws = start();
    expect(put(ws, patchSop(ws, (s) => ({ ...s, status: "published" }))).ok).toBe(false);
    const forged = patchDoc(ws, (d) => ({ ...d, versions: [{ id: "v", version: "1.0", label: "Terbit", note: "", createdAt: "", sop: { ...d.drafts[0].sop, status: "published" } }] }));
    expect(put(ws, forged).ok).toBe(false);
    const stamped = patchSop(ws, (s) => ({ ...s, approval: { ...s.approval, approvedStamp: { ...who(bambang), recordId: "x", at: "2026-01-01" } } }));
    expect(put(ws, stamped).ok).toBe(false);
  });
  it("menolak SOP baru yang sudah terbit", () => {
    const ws = patchSop(start(), (s) => ({ ...s, status: "published" }));
    expect(put(emptyWorkspace(), ws).ok).toBe(false);
  });
  it("menolak perubahan isi dan pelepasan kunci saat ditinjau, termasuk oleh peninjau", () => {
    const review = must(start(), rina, "submit");
    const edited = patchSop(review, (s) => ({ ...s, meta: { ...s.meta, title: "diam-diam diubah" } }));
    expect(put(review, edited).ok).toBe(false);
    expect(put(review, edited, hendra).ok).toBe(false);
    expect(put(review, patchSop(review, (s) => ({ ...s, status: "draft" }))).ok).toBe(false);
  });
  it("tetap mengizinkan alur sah: sunting draf, tetapkan versi, versi baru, sunting setelah ditolak", () => {
    const ws = start();
    expect(put(ws, patchSop(ws, (s) => ({ ...s, meta: { ...s.meta, title: "Judul baru" } }))).ok).toBe(true);
    const locked = act.lockVersion({ ws, sop: active(ws), actor: rina }, "1.0", "");
    expect(locked.ok && put(ws, locked.workspace).ok).toBe(true);
    const published = publish();
    const next = act.createVersion({ ws: published, sop: active(published), actor: rina }, "1.1", "revisi");
    expect(next.ok && put(published, next.workspace).ok).toBe(true);
    const rejected = must(must(start(), rina, "submit"), hendra, "reject");
    expect(put(rejected, patchSop(rejected, (s) => ({ ...s, meta: { ...s.meta, title: "Diperbaiki" } }))).ok).toBe(true);
  });
  it("peninjau tetap bisa berkomentar saat SOP ditinjau", () => {
    const review = must(start(), rina, "submit");
    const comment = { id: "c1", initials: "HW", author: hendra.name, target: "Judul", text: "cek", date: "Hari ini", replies: [] };
    const result = put(review, patchDoc(review, (d) => ({ ...d, comments: [comment] })), hendra);
    expect(result.ok && result.workspace.docs.d1.comments).toHaveLength(1);
  });
  it("membuang catatan audit persetujuan atau atas nama orang lain yang dikirim klien", () => {
    const ws = start();
    const fake = { ...ws.audit[0], id: "palsu", actorId: bambang.id, actor: bambang.name };
    const result = put(ws, { ...ws, audit: [...ws.audit, fake, { ...ws.audit[0], id: "palsu2", kind: "published" as const }] });
    expect(result.ok && result.workspace.audit.map((e) => e.id)).toEqual(ws.audit.map((e) => e.id));
  });
  it("setiap template menghasilkan Draf yang diterima server", () => {
    for (const t of TEMPLATES) {
      const made = addNewDoc(emptyWorkspace(), instantiate(t), rina, null, 2026).workspace;
      const result = put(emptyWorkspace(), made);
      expect(result.ok ? "ok" : `${t.slug}: ${result.error}`).toBe("ok");
    }
  });
});

describe("admin: melihat semua dan mengelola, tanpa ikut alur persetujuan", () => {
  const admin: PublicAccount = { id: "u-admin", name: "Admin", title: "Administrator", role: "kepala-divisi", departmentId: null, email: "a@x.id", isAdmin: true };

  it("membaca semua SOP termasuk draf, tetapi tidak bisa mengubah isinya", () => {
    const ws = start();
    expect(workspaceForAccount(ws, admin).docs.d1.drafts).toHaveLength(1);
    expect(put(ws, ws, admin).ok).toBe(true);
    expect(put(ws, patchSop(ws, (s) => ({ ...s, meta: { ...s.meta, title: "diubah admin" } })), admin).ok).toBe(false);
    expect(pickStartDoc(ws, admin)).toBe("d1");
  });

  it("bukan kandidat pemeriksa/pengesah, dan penugasan lama kepada admin tidak bisa diputuskan", () => {
    const all = [...SAMPLE_ACCOUNTS, admin];
    expect(approverCandidates(rina, all).map((a) => a.id)).not.toContain(admin.id);
    const review = patchSop(must(start(), rina, "submit"), (s) => ({ ...s, approval: { ...s.approval, reviewer: who(admin) } }));
    const result = runApprovalAction(review, admin, all, { docId: "d1", action: "approve", reason: "", seenSubmittedAt: active(review).approval.submittedAt ?? null });
    expect(result).toMatchObject({ ok: false, error: "Admin tidak ikut memeriksa atau mengesahkan SOP." });
  });
});

describe("SOP buatan Manager", () => {
  const byManager = () => {
    const sop = readySop("d1", who(hendra), who(hendra), who(bambang));
    return addNewDoc(emptyWorkspace(), { ...sop, approval: { owner: who(hendra), approver: who(bambang) } }, hendra, null, 2026).workspace;
  };

  it("langsung menunggu Direktur, tanpa pemeriksa, lalu bisa diterbitkan", () => {
    expect(reviewerCandidates(hendra, SAMPLE_ACCOUNTS)).toEqual([]);
    const waiting = must(byManager(), hendra, "submit");
    expect(active(waiting).status).toBe("approved");
    expect(active(waiting).approval.reviewer).toBeUndefined();
    expect(active(must(waiting, bambang, "approve")).status).toBe("published");
  });

  it("SOP buatan SPV tetap tidak bisa diajukan tanpa pemeriksa", () => {
    const ws = patchSop(start(), (s) => ({ ...s, approval: { ...s.approval, reviewer: undefined } }));
    expect(run(ws, rina, "submit").ok).toBe(false);
  });
});

describe("Direktur dan admin tidak membuat SOP", () => {
  it("menolak SOP baru dari Direktur, baik di database kosong maupun yang sudah terisi", () => {
    const made = addNewDoc(emptyWorkspace(), readySop("d2", who(bambang), who(hendra), who(bambang)), bambang, null, 2026).workspace;
    expect(put(emptyWorkspace(), made, bambang)).toMatchObject({ ok: false, status: 403 });
    const server = start();
    const added = { ...server, docs: { ...server.docs, ...made.docs } };
    expect(applyWorkspaceUpdate(server, added, bambang)).toMatchObject({ ok: false, status: 403 });
  });

  it("tanpa SOP yang bisa dibaca, Direktur tidak diberi SOP kosong", () => {
    expect(pickStartDoc(emptyWorkspace(), bambang)).toBeNull();
    expect(canCreateSop(bambang)).toBe(false);
    expect(canCreateSop(rina)).toBe(true);
    expect(canCreateSop(hendra)).toBe(true);
  });

  it("template menghasilkan SOP tanpa riwayat revisi contoh", () => {
    for (const t of TEMPLATES) expect(instantiate(t).revisions).toEqual([]);
  });
});

describe("tanda tangan digital", () => {
  it("memeriksa dan mengesahkan wajib punya tanda tangan; menolak tidak wajib", () => {
    const submitted = must(start(), rina, "submit");
    expect(run(submitted, hendra, "approve", undefined, null)).toMatchObject({ ok: false, status: 422, error: expect.stringContaining("tanda tangan") });
    const reviewed = must(submitted, hendra, "approve");
    expect(run(reviewed, bambang, "approve", undefined, null)).toMatchObject({ ok: false, status: 422 });
    expect(run(reviewed, bambang, "reject", undefined, null).ok).toBe(true);
  });

  it("gambar disalin server ke cap pemeriksa dan pengesah, bukan ke penolakan", () => {
    const published = publish();
    const approval = active(published).approval;
    expect(approval.reviewedStamp?.signature).toBe(SIGNATURE);
    expect(approval.approvedStamp?.signature).toBe(SIGNATURE);
    const rejected = must(must(start(), rina, "submit"), hendra, "reject");
    expect(active(rejected).approval.rejection?.signature).toBeUndefined();
  });

  it("tanda tangan penyusun ikut saat mengajukan bila ada, dan hilang saat ditarik atau ditolak", () => {
    const submitted = run(start(), rina, "submit");
    if (!submitted.ok) throw new Error(submitted.error);
    expect(active(submitted.workspace).approval.ownerSignature).toBe(SIGNATURE);
    const withdrawn = must(submitted.workspace, rina, "withdraw");
    expect(active(withdrawn).approval.ownerSignature).toBeUndefined();
    const rejected = must(submitted.workspace, hendra, "reject");
    expect(active(rejected).approval.ownerSignature).toBeUndefined();
  });

  it("klien tidak bisa menyisipkan tanda tangan palsu lewat PUT workspace", () => {
    const ws = start();
    const forged = patchSop(ws, (s) => ({ ...s, approval: { ...s.approval, ownerSignature: SIGNATURE } }));
    expect(put(ws, forged).ok).toBe(false);
  });
});

describe("catatan keputusan", () => {
  it("catatan saat setuju tersimpan di cap dan jejak audit; tanpa catatan tidak ada field kosong", () => {
    const submitted = must(start(), rina, "submit");
    const noted = runApprovalAction(submitted, hendra, SAMPLE_ACCOUNTS, { docId: "d1", action: "approve", reason: "  Lanjut, perbaiki typo di langkah 3  ", seenSubmittedAt: active(submitted).approval.submittedAt ?? null, signature: SIGNATURE });
    if (!noted.ok) throw new Error(noted.error);
    expect(active(noted.workspace).approval.reviewedStamp?.note).toBe("Lanjut, perbaiki typo di langkah 3");
    expect(noted.workspace.audit.some((e) => e.detail.includes("Catatan: Lanjut, perbaiki typo di langkah 3"))).toBe(true);
    const plain = runApprovalAction(submitted, hendra, SAMPLE_ACCOUNTS, { docId: "d1", action: "approve", reason: "", seenSubmittedAt: active(submitted).approval.submittedAt ?? null, signature: SIGNATURE });
    if (!plain.ok) throw new Error(plain.error);
    expect(active(plain.workspace).approval.reviewedStamp).not.toHaveProperty("note");
  });

  it("alasan penolakan sampai ke penyusun lewat approval.rejection", () => {
    const rejected = must(must(start(), rina, "submit"), hendra, "reject");
    expect(active(rejected).status).toBe("draft");
    expect(active(rejected).approval.rejection).toMatchObject({ name: hendra.name, reason: "perlu diperbaiki", stage: "review" });
    const entry = rejected.audit.find((e) => e.kind === "rejected");
    expect(entry).toMatchObject({ actorId: hendra.id, note: "perlu diperbaiki" });
  });
});

