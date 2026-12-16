import { describe, expect, it } from "vitest";
import { accountById, type Account } from "@/domain/accounts";
import { readySop } from "@/domain/testing";
import type { Sop } from "@/domain/sop";
import { myRoleOf } from "./access";
import * as act from "./docActions";
import { addNewDoc, emptyWorkspace, type WorkspaceState } from "./workspace";

const A = (id: string) => accountById(id) as Account;
const rina = A("u-rina");
const hendra = A("u-hendra");
const bambang = A("u-bambang");
const dewi = A("u-dewi");
const who = (a: Account) => ({ accountId: a.id, name: a.name, title: a.title });

function setup() {
  const base = readySop("d1", who(rina), who(hendra), who(bambang));
  const r = addNewDoc(emptyWorkspace(), base, rina, null, 2026);
  return { ws: r.workspace, sop: r.sop };
}
type S = { ws: WorkspaceState; sop: Sop };
function ok(res: act.Result, s: S): S {
  if (!res.ok) throw new Error(res.error);
  return { ws: res.workspace, sop: res.sop ?? s.sop };
}
const ctx = (s: S, actor: Account) => ({ ws: s.ws, sop: s.sop, actor });
function publish(s: S): S {
  let n = ok(act.submitForReview(ctx(s, rina)), s);
  n = ok(act.decide(ctx(n, hendra), "approve"), n);
  return ok(act.decide(ctx(n, bambang), "approve"), n);
}

describe("alur persetujuan", () => {
  it("hanya penyusun yang mengajukan, dan SOP yang belum lengkap ditolak", () => {
    const s = setup();
    expect(act.submitForReview(ctx(s, hendra)).ok).toBe(false);
    const incomplete = { ...s, sop: { ...s.sop, meta: { ...s.sop.meta, purpose: "" } } };
    const r = act.submitForReview(ctx(incomplete, rina));
    expect(r.ok).toBe(false);
  });

  it("ajukan → tinjau → sahkan: status, draf aktif, dan log ikut berubah", () => {
    const s0 = setup();
    const s1 = ok(act.submitForReview(ctx(s0, rina)), s0);
    expect(s1.sop.status).toBe("review");
    expect(s1.ws.docs.d1.drafts[0].sop.status).toBe("review");
    const s2 = ok(act.decide(ctx(s1, hendra), "approve"), s1);
    expect(s2.sop.status).toBe("approved");
    const s3 = ok(act.decide(ctx(s2, bambang), "approve"), s2);
    expect(s3.sop.status).toBe("published");
    expect(s3.sop.revisions).toHaveLength(1);
    expect(s3.ws.docs.d1.versions).toHaveLength(1);
    expect(s3.ws.audit.map((e) => e.kind)).toEqual(["created", "submitted", "shared", "shared", "approved", "published"]);
    expect(s3.ws.audit.every((e) => e.docId === "d1" && e.actorId !== "")).toBe(true);
  });

  it("hanya akun yang ditugaskan pada tahap itu yang boleh memutuskan; penyusun tidak bisa menyetujui sendiri", () => {
    const s = ok(act.submitForReview(ctx(setup(), rina)), setup());
    expect(act.decide(ctx(s, bambang), "approve").ok).toBe(false);
    expect(act.decide(ctx(s, rina), "approve").ok).toBe(false);
    expect(act.decide(ctx(s, dewi), "approve").ok).toBe(false);
  });

  it("penolakan wajib beralasan, mengembalikan ke Draf, dan menghapus cap", () => {
    const s = ok(act.submitForReview(ctx(setup(), rina)), setup());
    expect(act.decide(ctx(s, hendra), "reject", "  ").ok).toBe(false);
    const r = ok(act.decide(ctx(s, hendra), "reject", "Langkah 2 kurang jelas"), s);
    expect(r.sop.status).toBe("draft");
    expect(r.sop.approval.rejection?.reason).toBe("Langkah 2 kurang jelas");
    expect(r.ws.audit.at(-1)).toMatchObject({ kind: "rejected", actorId: "u-hendra" });
  });

  it("versi baru: hanya pemilik, versi harus lebih tinggi (1.10 > 1.9), nomor tetap, versi lama jadi Tidak berlaku saat versi baru terbit", () => {
    const s = publish(setup());
    const number = s.sop.meta.number;
    expect(act.createVersion(ctx(s, hendra), "1.1", "x").ok).toBe(false);
    expect(act.createVersion(ctx(s, rina), "1.0", "x").ok).toBe(false);
    expect(act.createVersion(ctx(s, rina), "1.1", "  ").ok).toBe(false);
    expect(act.createVersion(ctx(s, rina), "satu", "x").ok).toBe(false);
    let n = ok(act.createVersion(ctx(s, rina), "1.9", "Perbaikan langkah 2"), s);
    expect(n.sop.status).toBe("draft");
    expect(n.sop.meta.number).toBe(number);
    expect(n.sop.approval.reviewer).toBeUndefined();
    n = { ...n, sop: { ...n.sop, approval: { ...n.sop.approval, reviewer: who(hendra), approver: who(bambang) } } };
    n = ok(act.submitForReview(ctx(n, rina)), n);
    n = ok(act.decide(ctx(n, hendra), "approve"), n);
    n = ok(act.decide(ctx(n, bambang), "approve"), n);
    expect(n.ws.docs.d1.versions.map((v) => [v.version, v.sop.status])).toEqual([["1.9", "published"], ["1.0", "obsolete"]]);
  });

  it("bagian yang diubah ikut ke riwayat revisi saat terbit; kosong bila tidak diisi", () => {
    const s = publish(setup());
    let n = ok(act.createVersion(ctx(s, rina), "1.1", "Perbaikan", "Bagian 6.1 dan 7"), s);
    expect(n.sop.approval.changedSections).toBe("Bagian 6.1 dan 7");
    n = { ...n, sop: { ...n.sop, approval: { ...n.sop.approval, reviewer: who(hendra), approver: who(bambang) } } };
    n = ok(act.submitForReview(ctx(n, rina)), n);
    n = ok(act.decide(ctx(n, hendra), "approve"), n);
    n = ok(act.decide(ctx(n, bambang), "approve"), n);
    expect(n.sop.revisions.map((r) => [r.version, r.sections])).toEqual([["1.0", ""], ["1.1", "Bagian 6.1 dan 7"]]);
  });

  it("memulihkan versi lama menghasilkan Draf baru bernomor versi lebih tinggi tanpa cap lama", () => {
    const s = publish(setup());
    const v1 = s.ws.docs.d1.versions[0].id;
    const draft = ok(act.createVersion(ctx(s, rina), "1.1", "Perubahan"), s);
    const r = ok(act.restoreVersion(ctx(draft, rina), v1), draft);
    expect(r.sop.status).toBe("draft");
    expect(r.sop.meta.version).toBe("1.2");
    expect(r.sop.approval.approvedStamp).toBeUndefined();
    expect(r.sop.approval.reviewer).toBeUndefined();
    expect(act.restoreVersion(ctx(s, rina), v1).ok).toBe(false);
  });
});

describe("perbaikan hasil audit", () => {
  it("memulihkan versi tidak mengganti pemilik draf", () => {
    const s = publish(setup());
    const v1 = s.ws.docs.d1.versions[0].id;
    const draft = ok(act.createVersion(ctx(s, rina), "1.1", "Perubahan"), s);
    const r = ok(act.restoreVersion(ctx(draft, rina), v1), draft);
    expect(r.sop.approval.owner?.accountId).toBe(rina.id);
  });

  it("menetapkan versi 1.0 lalu menerbitkannya tidak membuat dua versi 1.0", () => {
    const s0 = setup();
    const locked = ok(act.lockVersion(ctx(s0, rina), s0.sop.meta.version, "titik awal"), s0);
    const s = publish(locked);
    const same = s.ws.docs.d1.versions.filter((v) => v.version === s0.sop.meta.version);
    expect(same).toHaveLength(1);
    expect(same[0].sop.status).toBe("published");
  });
});

describe("impor JSON", () => {
  it("status, nomor, versi, persetujuan, dan riwayat revisi dari berkas tidak dipercaya", () => {
    const s = setup();
    const forged: Sop = {
      ...s.sop,
      status: "published",
      meta: { ...s.sop.meta, title: "Judul baru", number: "SOP/PALSU/999/2026", version: "9.0" },
      approval: { owner: who(rina), reviewer: who(hendra), approver: who(bambang), approvedStamp: { ...who(bambang), recordId: "x", at: "2026-01-01T00:00:00Z" } },
      revisions: [{ version: "9.0", date: "2026-01-01", description: "palsu", sections: "", createdBy: "x", approvedBy: "y" }],
    };
    const r = ok(act.importSop(ctx(s, rina), forged), s);
    expect(r.sop.meta.title).toBe("Judul baru");
    expect(r.sop.status).toBe("draft");
    expect(r.sop.meta.number).toBe(s.sop.meta.number);
    expect(r.sop.meta.version).toBe("1.0");
    expect(r.sop.approval.approvedStamp).toBeUndefined();
    expect(r.sop.approval.reviewer).toBeUndefined();
    expect(r.sop.revisions).toEqual([]);
    expect(r.ws.audit.at(-1)?.kind).toBe("imported");
  });

  it("dokumen terkunci atau milik orang lain tidak bisa ditimpa lewat impor", () => {
    const s = ok(act.submitForReview(ctx(setup(), rina)), setup());
    expect(act.importSop(ctx(s, rina), s.sop).ok).toBe(false);
    expect(act.importSop(ctx(setup(), dewi), setup().sop).ok).toBe(false);
  });
});

describe("bagikan", () => {
  it("hanya pemilik; akses lewat id; tidak ganda; izin bisa diubah dan dicabut dengan jejak audit", () => {
    const s = setup();
    const c = { ws: s.ws, docId: "d1", actor: rina };
    expect(act.addShare({ ...c, actor: dewi }, hendra, "Dapat melihat").ok).toBe(false);
    const a = act.addShare(c, dewi, "Dapat melihat");
    if (!a.ok) throw new Error(a.error);
    expect(myRoleOf(a.workspace.docs.d1, "u-dewi")).toBe("Dapat melihat");
    expect(act.addShare({ ...c, ws: a.workspace }, dewi, "Dapat melihat").ok).toBe(false);
    expect(act.addShare({ ...c, ws: a.workspace }, rina, "Dapat melihat").ok).toBe(false);
    const shareId = a.workspace.docs.d1.shares.find((x) => x.accountId === "u-dewi")!.id;
    const b = act.changeShareRole({ ...c, ws: a.workspace }, shareId, "Dapat menyunting");
    if (!b.ok) throw new Error(b.error);
    expect(myRoleOf(b.workspace.docs.d1, "u-dewi")).toBe("Dapat menyunting");
    expect(act.changeShareRole({ ...c, ws: b.workspace, actor: dewi }, shareId, "Dapat melihat").ok).toBe(false);
    const d = act.removeShare({ ...c, ws: b.workspace }, shareId);
    if (!d.ok) throw new Error(d.error);
    expect(myRoleOf(d.workspace.docs.d1, "u-dewi")).toBeNull();
    expect(d.workspace.docs.d1.shared).toBe(false);
    expect(d.workspace.audit.map((e) => e.kind).slice(-3)).toEqual(["shared", "share-changed", "share-revoked"]);
  });
});

describe("draf", () => {
  it("draf aktif atau satu-satunya tidak bisa dihapus; penghapusan tercatat tanpa mengklaim nomor hangus", () => {
    const s0 = setup();
    const only = s0.ws.docs.d1.activeDraftId;
    expect(act.deleteDraft(ctx(s0, rina), only).ok).toBe(false);
    const s1 = ok(act.createDraft(ctx(s0, rina)), s0);
    expect(act.deleteDraft(ctx(s1, rina), s1.ws.docs.d1.activeDraftId).ok).toBe(false);
    const s2 = ok(act.deleteDraft(ctx(s1, rina), only), s1);
    expect(s2.ws.docs.d1.drafts).toHaveLength(1);
    expect(s2.ws.audit.at(-1)?.detail).not.toMatch(/hangus/);
  });

  it("pengguna hanya-lihat tidak bisa membuat draf", () => {
    const s = setup();
    expect(act.createDraft(ctx(s, dewi)).ok).toBe(false);
  });
});

describe("akses pemeriksa dan pengesah", () => {
  it("saat diajukan, pemeriksa dan pengesah otomatis bisa membuka SOP (izin lihat) dan itu tercatat", () => {
    const s0 = setup();
    expect(myRoleOf(s0.ws.docs.d1, "u-hendra")).toBeNull();
    const s1 = ok(act.submitForReview(ctx(s0, rina)), s0);
    expect(myRoleOf(s1.ws.docs.d1, "u-hendra")).toBe("Dapat melihat");
    expect(myRoleOf(s1.ws.docs.d1, "u-bambang")).toBe("Dapat melihat");
    expect(s1.ws.audit.filter((e) => e.kind === "shared")).toHaveLength(2);
    // sudah punya akses → tidak digandakan
    const s2 = ok(act.decide(ctx(s1, hendra), "reject", "Perbaiki langkah 2"), s1);
    const s3 = ok(act.submitForReview(ctx(s2, rina)), s2);
    expect(s3.ws.docs.d1.shares.filter((x) => x.accountId === "u-hendra")).toHaveLength(1);
  });

  it("izin akun yang sedang ditunggu keputusannya tidak bisa dicabut pemilik", () => {
    const s = ok(act.submitForReview(ctx(setup(), rina)), setup());
    const shareId = s.ws.docs.d1.shares.find((x) => x.accountId === "u-hendra")!.id;
    expect(act.removeShare({ ws: s.ws, docId: "d1", actor: rina }, shareId).ok).toBe(false);
  });
});

describe("tarik kembali pengajuan", () => {
  it("hanya penyusun, hanya saat Ditinjau/Disetujui; kembali ke Draf tanpa cap dan tercatat", () => {
    const s0 = setup();
    expect(act.withdraw(ctx(s0, rina)).ok).toBe(false); // masih Draf
    const s1 = ok(act.submitForReview(ctx(s0, rina)), s0);
    expect(act.withdraw(ctx(s1, hendra)).ok).toBe(false); // bukan penyusun
    const s2 = ok(act.decide(ctx(s1, hendra), "approve"), s1);
    const w = ok(act.withdraw(ctx(s2, rina)), s2);
    expect(w.sop.status).toBe("draft");
    expect(w.sop.approval.reviewedStamp).toBeUndefined();
    expect(w.sop.approval.submittedAt).toBeUndefined();
    expect(w.sop.approval.reviewer?.accountId).toBe("u-hendra"); // pilihan pemeriksa dipertahankan
    expect(w.ws.docs.d1.drafts[0].sop.status).toBe("draft");
    expect(w.ws.audit.at(-1)).toMatchObject({ kind: "withdrawn", actorId: "u-rina" });
    expect(act.submitForReview(ctx(w, rina)).ok).toBe(true); // bisa diajukan ulang
  });
});


describe("peran pemeriksa dan pengesah dicek saat diajukan", () => {
  it("pemeriksa dari departemen lain atau bukan kepala bagian ditolak", () => {
    const s = setup();
    const agus = accountById("u-agus") as Account;
    const wrongDept = { ...s, sop: { ...s.sop, approval: { ...s.sop.approval, reviewer: who(agus) } } };
    expect(act.submitForReview(ctx(wrongDept, rina)).ok).toBe(false);
    const staf = { ...s, sop: { ...s.sop, approval: { ...s.sop.approval, reviewer: who(dewi) } } };
    expect(act.submitForReview(ctx(staf, rina)).ok).toBe(false);
    const wrongApprover = { ...s, sop: { ...s.sop, approval: { ...s.sop.approval, approver: who(hendra) } } };
    expect(act.submitForReview(ctx(wrongApprover, rina)).ok).toBe(false);
    expect(act.submitForReview(ctx(s, rina)).ok).toBe(true);
  });
});
