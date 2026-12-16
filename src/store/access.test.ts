import { describe, expect, it } from "vitest";
import { SAMPLE_ACCOUNTS } from "@/domain/accounts";
import { createEmptySop, type Sop } from "@/domain/sop";
import { addNewDoc, emptyWorkspace, type DocRecord, type VersionEntry, type WorkspaceState } from "./workspace";
import { docStatusOf } from "./workspace";
import { accessOf, awaitingDecision, canShare, isReadOnly, myRoleOf, pendingDecisionBy, pickStartDoc, workspaceForAccount } from "./access";
import { safeNextPath } from "./session";

const [rina, hendra, dewi, agus, bambang] = SAMPLE_ACCOUNTS;

function makeDoc(id: string, owner: (typeof SAMPLE_ACCOUNTS)[number]) {
  const r = addNewDoc(emptyWorkspace(), createEmptySop(id), owner, null, 2026);
  return { doc: r.doc, sop: r.sop };
}
const wsOf = (...docs: DocRecord[]): WorkspaceState => ({ ...emptyWorkspace(), docs: Object.fromEntries(docs.map((d) => [d.id, d])) });
const withStatus = (doc: DocRecord, patch: Partial<Sop>): DocRecord => ({
  ...doc,
  drafts: doc.drafts.map((d) => (d.id === doc.activeDraftId ? { ...d, sop: { ...d.sop, ...patch } } : d)),
});

describe("myRoleOf()", () => {
  it("pemilik → Pemilik; penerima bagikan → perannya; lainnya → null", () => {
    const { doc } = makeDoc("a", rina);
    const shared: DocRecord = {
      ...doc,
      shares: [...doc.shares, { id: "s1", initials: "DL", name: dewi.name, role: "Dapat melihat", accountId: dewi.id }],
    };
    expect(myRoleOf(shared, rina.id)).toBe("Pemilik");
    expect(myRoleOf(shared, dewi.id)).toBe("Dapat melihat");
    expect(myRoleOf(shared, agus.id)).toBeNull();
    expect(myRoleOf(shared, "")).toBeNull();
  });

  it("entri bagikan lama tanpa accountId tidak memberi akses ke siapa pun", () => {
    const { doc } = makeDoc("a", rina);
    const legacy: DocRecord = { ...doc, shares: [...doc.shares, { id: "s1", initials: "DK", name: "Divisi Keuangan", role: "Dapat menyunting" }] };
    expect(myRoleOf(legacy, agus.id)).toBeNull();
  });
});

describe("accessOf()", () => {
  it("draf: pemilik eksplisit, kepala bagian satu departemen membaca, departemen lain tidak punya akses", () => {
    const { doc } = makeDoc("a", rina);
    expect(accessOf(doc, rina)).toEqual({ role: "Pemilik", level: "explicit" });
    expect(accessOf(doc, hendra)).toEqual({ role: "Dapat melihat", level: "supervisor" });
    expect(accessOf(doc, dewi)).toBeNull();
    expect(accessOf(doc, agus)).toBeNull();
    expect(accessOf(doc, bambang)).toBeNull();
  });

  it("versi terbit terbuka dibaca satu departemen dan kepala divisi, bukan departemen lain", () => {
    const { doc, sop } = makeDoc("a", rina);
    const published: DocRecord = { ...doc, versions: [{ sop: { ...sop, status: "published" } } as unknown as VersionEntry] };
    expect(accessOf(published, bambang)).toEqual({ role: "Dapat melihat", level: "published" });
    expect(accessOf(published, hendra)?.role).toBe("Dapat melihat");
    expect(accessOf(published, dewi)).toBeNull();
  });
});

describe("workspaceForAccount()", () => {
  it("hanya memuat dokumen yang boleh dilihat akun, tanpa mengubah workspace asal", () => {
    const a = makeDoc("a", rina).doc;
    const b = makeDoc("b", dewi).doc;
    const ws = wsOf(a, b);
    expect(Object.keys(workspaceForAccount(ws, rina).docs)).toEqual(["a"]);
    expect(Object.keys(workspaceForAccount(ws, dewi).docs)).toEqual(["b"]);
    expect(Object.keys(workspaceForAccount(ws, hendra).docs)).toEqual(["a"]);
    expect(Object.keys(workspaceForAccount(ws, bambang).docs)).toEqual([]);
    expect(Object.keys(ws.docs)).toHaveLength(2);
  });
});

describe("isReadOnly() dan canShare()", () => {
  it("pemilik bisa menyunting Draf; selain Draf, izin lihat, atau layar HP → hanya baca", () => {
    const { doc, sop } = makeDoc("a", rina);
    expect(isReadOnly({ account: rina, doc, sop })).toBe(false);
    expect(isReadOnly({ account: rina, doc, sop, mobile: true })).toBe(true);
    expect(isReadOnly({ account: rina, doc, sop: { ...sop, status: "review" } })).toBe(true);
    expect(isReadOnly({ account: hendra, doc, sop })).toBe(true);
    expect(isReadOnly({ account: null, doc, sop })).toBe(true);
  });

  it("hanya pemilik yang boleh membagikan", () => {
    const { doc } = makeDoc("a", rina);
    expect(canShare(doc, rina)).toBe(true);
    expect(canShare(doc, hendra)).toBe(false);
    expect(canShare(null, rina)).toBe(false);
  });
});

describe("keputusan tertunda", () => {
  it("menunggu pemeriksa saat Ditinjau, pengesah saat Disetujui, tidak ada saat Draf", () => {
    const { doc, sop } = makeDoc("a", rina);
    const approval = {
      ...sop.approval,
      reviewer: { accountId: hendra.id, name: hendra.name, title: hendra.title },
      approver: { accountId: bambang.id, name: bambang.name, title: bambang.title },
    };
    expect(pendingDecisionBy(withStatus(doc, { approval }))).toBeNull();
    expect(pendingDecisionBy(withStatus(doc, { approval, status: "review" }))).toMatchObject({ accountId: hendra.id, stage: "review" });
    expect(pendingDecisionBy(withStatus(doc, { approval, status: "approved" }))).toMatchObject({ accountId: bambang.id, stage: "approval" });
  });

  it("awaitingDecision() hanya memuat dokumen yang menunggu akun itu", () => {
    const { doc, sop } = makeDoc("a", rina);
    const approval = { ...sop.approval, reviewer: { accountId: hendra.id, name: hendra.name, title: hendra.title } };
    const ws = wsOf(withStatus(doc, { approval, status: "review" }));
    expect(awaitingDecision(ws, hendra.id).map((d) => d.id)).toEqual(["a"]);
    expect(awaitingDecision(ws, bambang.id)).toEqual([]);
  });
});

describe("safeNextPath()", () => {
  it("hanya menerima alamat editor di situs ini", () => {
    expect(safeNextPath("/editor/sop_abc123")).toBe("/editor/sop_abc123");
    expect(safeNextPath("/editor/a/b")).toBe("/");
    expect(safeNextPath("https://jahat.example/editor/x")).toBe("/");
    expect(safeNextPath("//jahat.example")).toBe("/");
    expect(safeNextPath("/masuk")).toBe("/");
    expect(safeNextPath(null)).toBe("/");
  });
});

describe("regresi: dokumen yang disaring server", () => {
  it("id terakhir yang sudah tidak ada di workspace diabaikan, bukan membuka halaman buntu", () => {
    const { doc } = makeDoc("milik", rina);
    expect(pickStartDoc(wsOf(doc), rina, "sudah-dicabut")).toBe("milik");
    expect(pickStartDoc(wsOf(), rina, "sudah-dicabut")).toBeNull();
  });

  it("pembaca versi terbit tetap melihat status Terbit walau draf tidak dikirim", () => {
    const { doc, sop } = makeDoc("terbit", rina);
    const published: VersionEntry = { id: "v1", version: "1.0", label: "Terbit", note: "", createdAt: "", sop: { ...sop, status: "published" } };
    const redacted = workspaceForAccount(wsOf({ ...doc, versions: [published] }), { ...rina, id: "u-lain" }).docs.terbit;
    expect(redacted.drafts).toEqual([]);
    expect(docStatusOf(redacted)).toBe("published");
  });
});
