import { describe, expect, it } from "vitest";
import { accountById, type Account } from "@/domain/accounts";
import { readySop } from "@/domain/testing";
import * as act from "@/store/docActions";
import { addNewDoc, emptyWorkspace, type WorkspaceState } from "@/store/workspace";
import type { PublicAccount } from "./accounts";
import { findOrphans, revokeSharesOf, transferOrphans } from "./transfer";
import { applyWorkspaceUpdate, filterWorkspaceForAccount } from "./workspaceAccess";

const A = (id: string) => accountById(id) as Account;
const rina = A("u-rina");
const hendra = A("u-hendra");
const bambang = A("u-bambang");
const dewi = A("u-dewi");
const who = (a: Account) => ({ accountId: a.id, name: a.name, title: a.title });
const pub = (a: Account, isAdmin = false): PublicAccount => ({ ...a, email: `${a.id}@contoh.id`, isAdmin });
const admin = pub({ id: "u-admin", name: "Admin", title: "Administrator", role: "kepala-divisi", departmentId: null }, true);
/** Rina sudah berhenti: tidak ada di daftar akun aktif */
const active = new Set([hendra.id, bambang.id, dewi.id, admin.id]);

function draftDoc(): WorkspaceState {
  return addNewDoc(emptyWorkspace(), readySop("d1", who(rina), who(hendra), who(bambang)), rina, null, 2026).workspace;
}
function publishedDoc(): { ws: WorkspaceState; sop: Parameters<typeof act.createVersion>[0]["sop"] } {
  const r = addNewDoc(emptyWorkspace(), readySop("d1", who(rina), who(hendra), who(bambang)), rina, null, 2026);
  const run = (res: act.Result, s: { ws: WorkspaceState; sop: typeof r.sop }) => {
    if (!res.ok) throw new Error(res.error);
    return { ws: res.workspace, sop: res.sop ?? s.sop };
  };
  let s = { ws: r.workspace, sop: r.sop };
  s = run(act.submitForReview({ ...s, actor: rina }), s);
  s = run(act.decide({ ...s, actor: hendra }, "approve"), s);
  s = run(act.decide({ ...s, actor: bambang }, "approve"), s);
  return s;
}
const okOutcome = (o: ReturnType<typeof transferOrphans>) => {
  if (!o.ok) throw new Error(o.error);
  return o;
};

describe("findOrphans()", () => {
  it("mengelompokkan SOP yang pemiliknya tidak aktif dan menandai yang sedang diproses", () => {
    const groups = findOrphans(draftDoc(), active);
    expect(groups).toHaveLength(1);
    expect(groups[0].ownerId).toBe(rina.id);
    expect(groups[0].docs[0]).toMatchObject({ id: "d1", status: "draft", blocked: false });
    expect(findOrphans(draftDoc(), new Set([...active, rina.id]))).toEqual([]);
  });
});

describe("transferOrphans()", () => {
  it("draf: pemilik, daftar berbagi, stempel penyusun, dan audit berpindah; pemilik baru bisa menyunting lewat aturan server", () => {
    const out = okOutcome(transferOrphans(draftDoc(), rina.id, pub(dewi), admin, active));
    const doc = out.workspace.docs.d1;
    expect(out.moved.map((d) => d.id)).toEqual(["d1"]);
    expect(doc).toMatchObject({ ownerId: dewi.id, ownerName: dewi.name, ownerDepartmentId: dewi.departmentId });
    expect(doc.shares.filter((s) => s.role === "Pemilik").map((s) => s.accountId)).toEqual([dewi.id]);
    expect(doc.drafts[0].sop.approval.owner?.accountId).toBe(dewi.id);
    expect(out.workspace.audit.some((e) => e.kind === "owner-transferred" && e.docId === "d1" && e.actorId === admin.id)).toBe(true);

    const view = filterWorkspaceForAccount(out.workspace, pub(dewi))!;
    const edited = { ...view, docs: { ...view.docs, d1: { ...view.docs.d1, title: "Judul baru" } } };
    expect(applyWorkspaceUpdate(out.workspace, edited, pub(dewi)).ok).toBe(true);
  });

  it("SOP terbit: stempel penyusun lama tidak diubah (riwayat), tetapi pemilik baru bisa membuat versi baru yang sah di server", () => {
    const s = publishedDoc();
    const before = JSON.stringify(s.ws.docs.d1.versions);
    const out = okOutcome(transferOrphans(s.ws, rina.id, pub(dewi), admin, active));
    const doc = out.workspace.docs.d1;
    expect(doc.ownerId).toBe(dewi.id);
    expect(JSON.stringify(doc.versions)).toBe(before);
    expect(doc.drafts.find((d) => d.id === doc.activeDraftId)?.sop.approval.owner?.accountId).toBe(rina.id);

    const sop = doc.drafts.find((d) => d.id === doc.activeDraftId)!.sop;
    const created = act.createVersion({ ws: out.workspace, sop, actor: dewi }, "1.1", "Pembaruan oleh pemilik baru");
    if (!created.ok) throw new Error(created.error);
    expect(created.sop?.approval.owner?.accountId).toBe(dewi.id);
    const view = filterWorkspaceForAccount(out.workspace, pub(dewi))!;
    const res = applyWorkspaceUpdate(out.workspace, { ...view, docs: { ...view.docs, d1: created.workspace.docs.d1 } }, pub(dewi));
    expect(res.ok, res.ok ? "" : res.error).toBe(true);
    // orang lain tetap tidak boleh membuat versi baru
    expect(act.createVersion({ ws: out.workspace, sop, actor: hendra }, "1.1", "x").ok).toBe(false);
  });

  it("SOP yang sedang diperiksa dilewati dan tidak diubah", () => {
    const r = addNewDoc(emptyWorkspace(), readySop("d1", who(rina), who(hendra), who(bambang)), rina, null, 2026);
    const submitted = act.submitForReview({ ws: r.workspace, sop: r.sop, actor: rina });
    if (!submitted.ok) throw new Error(submitted.error);
    const out = okOutcome(transferOrphans(submitted.workspace, rina.id, pub(dewi), admin, active));
    expect(out.moved).toEqual([]);
    expect(out.skipped.map((d) => [d.id, d.blocked])).toEqual([["d1", true]]);
    expect(out.workspace.docs.d1.ownerId).toBe(rina.id);
  });

  it("menolak mengalihkan dari akun yang masih aktif atau ke akun yang sama", () => {
    expect(transferOrphans(draftDoc(), hendra.id, pub(dewi), admin, active).ok).toBe(false);
    expect(transferOrphans(draftDoc(), rina.id, pub(rina), admin, active).ok).toBe(false);
  });

  it("klien tidak bisa memalsukan audit owner-transferred", () => {
    const ws = draftDoc();
    const view = filterWorkspaceForAccount(ws, pub(rina))!;
    const fake = { ...view.audit[0], id: "palsu", kind: "owner-transferred" as const, actorId: rina.id };
    const res = applyWorkspaceUpdate(ws, { ...view, audit: [...view.audit, fake] }, pub(rina));
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.workspace.audit.some((e) => e.id === "palsu")).toBe(false);
  });
});

describe("revokeSharesOf()", () => {
  const shared = (role: "Dapat menyunting" | "Dapat melihat" = "Dapat menyunting") => {
    const base = addNewDoc(emptyWorkspace(), readySop("d1", who(dewi), who(hendra), who(bambang)), dewi, null, 2026);
    const res = act.addShare({ ws: base.workspace, docId: "d1", actor: dewi }, rina, role);
    if (!res.ok) throw new Error(res.error);
    return res.workspace;
  };

  it("mencabut izin tim akun nonaktif di SOP milik orang lain, mencatat audit, dan merapikan penanda berbagi", () => {
    const ws = shared();
    expect(ws.docs.d1.shares.some((s) => s.accountId === rina.id)).toBe(true);
    const out = revokeSharesOf(ws, rina.id, admin);
    expect(out.removed).toEqual(["d1"]);
    expect(out.workspace.docs.d1.shares.some((s) => s.accountId === rina.id)).toBe(false);
    expect(out.workspace.docs.d1.shares.some((s) => s.role === "Pemilik")).toBe(true);
    expect(out.workspace.docs.d1.shared).toBe(false);
    expect(out.workspace.audit.some((e) => e.kind === "share-revoked" && e.docId === "d1" && e.actorId === admin.id)).toBe(true);
  });

  it("tidak menyentuh SOP milik akun itu sendiri atau izin orang lain", () => {
    const ws = shared();
    const own = revokeSharesOf(ws, dewi.id, admin);
    expect(own.removed).toEqual([]);
    expect(own.workspace.docs.d1.ownerId).toBe(dewi.id);
    const other = revokeSharesOf(ws, bambang.id, admin);
    expect(other.workspace.docs.d1.shares.some((s) => s.accountId === rina.id)).toBe(true);
  });

  it("dilewati bila akun itu pemeriksa yang sedang ditunggu pada SOP berstatus review", () => {
    const base = addNewDoc(emptyWorkspace(), readySop("d1", who(rina), who(hendra), who(bambang)), rina, null, 2026);
    const submitted = act.submitForReview({ ws: base.workspace, sop: base.sop, actor: rina });
    if (!submitted.ok) throw new Error(submitted.error);
    expect(submitted.workspace.docs.d1.shares.some((s) => s.accountId === hendra.id)).toBe(true);
    const out = revokeSharesOf(submitted.workspace, hendra.id, admin);
    expect(out.kept).toEqual(["d1"]);
    expect(out.removed).toEqual([]);
    expect(out.workspace.docs.d1.shares.some((s) => s.accountId === hendra.id)).toBe(true);
  });
});
