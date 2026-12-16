import { describe, expect, it } from "vitest";
import { SAMPLE_ACCOUNTS, accountById, type Account } from "@/domain/accounts";
import { createEmptySop, type Sop } from "@/domain/sop";
import { isReadOnly, myRoleOf, visibleDocs, workspaceForAccount } from "./access";
import { addNewDoc, docStatusOf, emptyWorkspace, ensureDocInWorkspace, stageIndexOf } from "./workspace";

const rina = accountById("u-rina") as Account;
const dewi = accountById("u-dewi") as Account;
const bambang = accountById("u-bambang") as Account;

describe("akun contoh", () => {
  it("dua departemen, masing-masing satu staf dan satu kepala bagian, plus satu kepala divisi bersama", () => {
    const by = (role: string, dept: string | null) => SAMPLE_ACCOUNTS.filter((a) => a.role === role && a.departmentId === dept).length;
    expect(by("staf", "sek")).toBe(1);
    expect(by("kepala-bagian", "sek")).toBe(1);
    expect(by("staf", "keu")).toBe(1);
    expect(by("kepala-bagian", "keu")).toBe(1);
    expect(by("kepala-divisi", null)).toBe(1);
    expect(new Set(SAMPLE_ACCOUNTS.map((a) => a.id)).size).toBe(SAMPLE_ACCOUNTS.length);
  });

  it("setiap departemen akun ada di konfigurasi: satu definisi, satu kode", () => {
    const ws = emptyWorkspace();
    for (const a of SAMPLE_ACCOUNTS.filter((x) => x.departmentId)) {
      expect(ws.config.departments.some((d) => d.id === a.departmentId)).toBe(true);
    }
  });
});

describe("addNewDoc()", () => {
  it("memberi nomor otomatis menurut departemen pemilik, menyalinnya ke SOP, dan mencatat log", () => {
    const { workspace, doc, sop } = addNewDoc(emptyWorkspace(), createEmptySop("s1"), dewi, null, 2026);
    expect(doc.number).toBe("SOP/KEU/001/2026");
    expect(sop.meta.number).toBe(doc.number);
    expect(doc.drafts[0].sop.meta.number).toBe(doc.number);
    expect(sop.meta.unit).toBe("Keuangan");
    expect(sop.approval.owner).toMatchObject({ accountId: "u-dewi", name: "Dewi Lestari" });
    expect(doc.ownerId).toBe("u-dewi");
    expect(doc.folderId).toBe("f-keuangan");
    expect(doc.shares[0]).toMatchObject({ role: "Pemilik", accountId: "u-dewi", name: "Dewi Lestari" });
    expect(workspace.audit).toHaveLength(1);
    expect(workspace.audit[0]).toMatchObject({ kind: "created", docId: "s1", number: doc.number, actorId: "u-dewi" });
  });

  it("nomor berikutnya naik, dan nomor berbeda per departemen", () => {
    let ws = emptyWorkspace();
    ws = addNewDoc(ws, createEmptySop("a"), dewi, null, 2026).workspace;
    ws = addNewDoc(ws, createEmptySop("b"), dewi, null, 2026).workspace;
    ws = addNewDoc(ws, createEmptySop("c"), rina, null, 2026).workspace;
    expect([ws.docs.a.number, ws.docs.b.number, ws.docs.c.number]).toEqual(["SOP/KEU/001/2026", "SOP/KEU/002/2026", "SOP/SEK/001/2026"]);
  });

  it("dokumen dihapus tidak mengembalikan nomor: penghitung tidak turun", () => {
    let ws = addNewDoc(emptyWorkspace(), createEmptySop("a"), dewi, null, 2026).workspace;
    const { a: _gone, ...rest } = ws.docs;
    void _gone;
    ws = { ...ws, docs: rest };
    expect(addNewDoc(ws, createEmptySop("b"), dewi, null, 2026).doc.number).toBe("SOP/KEU/002/2026");
  });

  it("unit yang sudah diisi tidak ditimpa; nomor bawaan template ditimpa", () => {
    const sop: Sop = createEmptySop("t");
    sop.meta.unit = "Bagian Pelayanan";
    sop.meta.number = "CONTOH-1";
    const r = addNewDoc(emptyWorkspace(), sop, rina, null, 2026);
    expect(r.sop.meta.unit).toBe("Bagian Pelayanan");
    expect(r.sop.meta.number).toBe("SOP/SEK/001/2026");
  });

  it("kepala divisi (lintas departemen) memakai kode UMUM", () => {
    expect(addNewDoc(emptyWorkspace(), createEmptySop("x"), bambang, null, 2026).doc.number).toBe("SOP/UMUM/001/2026");
  });
});

describe("ensureDocInWorkspace()", () => {
  it("membuat dokumen baru untuk SOP yang belum tercatat", () => {
    const r = ensureDocInWorkspace(emptyWorkspace(), createEmptySop("n"), rina);
    expect(r.changed).toBe(true);
    expect(r.doc.number).toMatch(/^SOP\/SEK\/001\/\d{4}$/);
    expect(r.sop.meta.number).toBe(r.doc.number);
  });

  it("nomor yang diketik atau dibawa dari luar dikembalikan ke nomor dokumen, tanpa log tambahan", () => {
    const first = ensureDocInWorkspace(emptyWorkspace(), createEmptySop("n"), rina);
    const tampered: Sop = { ...first.sop, meta: { ...first.sop.meta, number: "DIKETIK-SENDIRI", title: "Baru" } };
    const second = ensureDocInWorkspace(first.workspace, tampered, rina);
    expect(second.doc.number).toBe(first.doc.number);
    expect(second.sop.meta.number).toBe(first.doc.number);
    expect(second.workspace.docs.n.drafts[0].sop.meta.number).toBe(first.doc.number);
    expect(second.workspace.docs.n.title).toBe("Baru");
    expect(second.workspace.audit).toHaveLength(1);
  });

  it("tidak berubah bila SOP yang sama dimuat ulang", () => {
    const first = ensureDocInWorkspace(emptyWorkspace(), createEmptySop("n"), rina);
    const again = ensureDocInWorkspace(first.workspace, first.sop, rina);
    expect(again.changed).toBe(false);
    expect(again.workspace).toBe(first.workspace);
  });
});

describe("status, peran, dan akses", () => {
  it("status dan tahap diturunkan dari status SOP; tidak disimpan terpisah", () => {
    const { doc, sop } = addNewDoc(emptyWorkspace(), createEmptySop("s"), rina, null, 2026);
    expect(docStatusOf(doc)).toBe("draft");
    expect(docStatusOf(doc, { ...sop, status: "review" })).toBe("review");
    expect((["draft", "review", "approved", "published", "obsolete"] as const).map(stageIndexOf)).toEqual([0, 1, 2, 3, 3]);
  });

  it("tiap akun hanya melihat SOP miliknya dan yang dibagikan kepadanya", () => {
    let ws = emptyWorkspace();
    ws = addNewDoc(ws, createEmptySop("rina1"), rina, null, 2026).workspace;
    ws = addNewDoc(ws, createEmptySop("dewi1"), dewi, null, 2026).workspace;
    expect(visibleDocs(ws, rina).map((d) => d.id)).toEqual(["rina1"]);
    expect(visibleDocs(ws, dewi).map((d) => d.id)).toEqual(["dewi1"]);
    expect(visibleDocs(ws, bambang)).toEqual([]);

    const shared = { id: "sh2", initials: "DL", name: "Dewi Lestari", role: "Dapat melihat" as const, accountId: "u-dewi" };
    ws = { ...ws, docs: { ...ws.docs, rina1: { ...ws.docs.rina1, shares: [...ws.docs.rina1.shares, shared] } } };
    expect(visibleDocs(ws, dewi).map((d) => d.id).sort()).toEqual(["dewi1", "rina1"]);
    expect(myRoleOf(ws.docs.rina1, "u-dewi")).toBe("Dapat melihat");
    expect(myRoleOf(ws.docs.rina1, "u-rina")).toBe("Pemilik");
    expect(myRoleOf(ws.docs.rina1, "u-agus")).toBeNull();
    expect(Object.keys(workspaceForAccount(ws, rina).docs)).toEqual(["rina1"]);
    expect(workspaceForAccount(ws, rina).audit.every((e) => e.docId === "rina1")).toBe(true);
  });

  it("peran dicocokkan lewat id: nama yang sama tidak memberi akses", () => {
    const { doc } = addNewDoc(emptyWorkspace(), createEmptySop("x"), rina, null, 2026);
    const imposter = { ...doc, shares: [...doc.shares, { id: "z", initials: "XX", name: "Dewi Lestari", role: "Dapat menyunting" as const }] };
    expect(myRoleOf(imposter, "u-dewi")).toBeNull();
  });

  it("isReadOnly: status mengalahkan izin; hanya-lihat dan HP selalu baca saja", () => {
    const { doc, sop } = addNewDoc(emptyWorkspace(), createEmptySop("x"), rina, null, 2026);
    const edit = { ...doc, shares: [...doc.shares, { id: "e", initials: "DL", name: "Dewi", role: "Dapat menyunting" as const, accountId: "u-dewi" }] };
    expect(isReadOnly({ account: rina, doc, sop })).toBe(false);
    expect(isReadOnly({ account: dewi, doc: edit, sop })).toBe(false);
    expect(isReadOnly({ account: dewi, doc, sop })).toBe(true);
    expect(isReadOnly({ account: rina, doc, sop, mobile: true })).toBe(true);
    expect(isReadOnly({ account: rina, doc, sop: { ...sop, status: "review" } })).toBe(true);
    expect(isReadOnly({ account: dewi, doc: edit, sop: { ...sop, status: "published" } })).toBe(true);
    expect(isReadOnly({ account: null, doc, sop })).toBe(true);
  });
});

describe("dokumen awal setelah masuk", () => {
  it("id terakhir yang sudah tidak boleh diakses dilewati (akun diganti atau izin dicabut)", async () => {
    const { pickStartDoc } = await import("./access");
    let ws = addNewDoc(emptyWorkspace(), createEmptySop("rina1"), rina, null, 2026).workspace;
    ws = addNewDoc(ws, createEmptySop("dewi1"), dewi, null, 2026).workspace;
    expect(pickStartDoc(ws, dewi, "rina1")).toBe("dewi1"); // bukan miliknya → SOP miliknya sendiri
    expect(pickStartDoc(ws, dewi, "dewi1")).toBe("dewi1");
    expect(pickStartDoc(ws, bambang, "rina1")).toBeNull(); // tidak punya apa-apa → SOP baru
    expect(pickStartDoc(ws, dewi, "belum-ada")).toBe("dewi1"); // hilang dari workspace (dicabut/dihapus) → SOP miliknya
  });

  it("dokumen yang menunggu keputusan akun didahulukan, dan terdaftar sebagai menunggu", async () => {
    const { pickStartDoc, awaitingDecision } = await import("./access");
    const hendra = accountById("u-hendra") as Account;
    const sop = createEmptySop("w1");
    sop.status = "review";
    sop.approval = { owner: { accountId: "u-rina", name: "Rina", title: "" }, reviewer: { accountId: "u-hendra", name: hendra.name, title: "" } };
    let ws = addNewDoc(emptyWorkspace(), sop, rina, null, 2026).workspace;
    ws = { ...ws, docs: { ...ws.docs, w1: { ...ws.docs.w1, shares: [...ws.docs.w1.shares, { id: "x", initials: "HW", name: hendra.name, role: "Dapat melihat", accountId: "u-hendra" }] } } };
    expect(awaitingDecision(ws, "u-hendra").map((d) => d.id)).toEqual(["w1"]);
    expect(awaitingDecision(ws, "u-rina")).toEqual([]);
    expect(pickStartDoc(ws, hendra, null)).toBe("w1");
  });
});

describe("akses dokumen tanpa pemilik atau izin lama", () => {
  it("izin lama tanpa accountId dan dokumen tanpa pemilik tidak bisa diakses siapa pun", async () => {
    const { myRoleOf } = await import("./access");
    const { doc } = addNewDoc(emptyWorkspace(), createEmptySop("a"), rina, null, 2026);
    const legacy = { ...doc, shares: [...doc.shares, { id: "s1", initials: "DK", name: "Divisi Keuangan", role: "Dapat menyunting" as const }] };
    expect(myRoleOf(legacy, "u-dewi")).toBeNull();
    expect(myRoleOf({ ...doc, ownerId: "" }, "u-rina")).toBeNull();
    expect(myRoleOf(doc, "")).toBeNull();
  });
});


describe("akses baca per departemen", () => {
  const hendra = accountById("u-hendra") as Account; // kepala bagian Kesekretariatan
  const agus = accountById("u-agus") as Account; // kepala bagian Keuangan
  const rina2 = { ...rina, id: "u-rina2", name: "Rekan Rina" }; // staf lain di Kesekretariatan

  function docWith(statusOfVersions: "published" | "none") {
    const base = addNewDoc(emptyWorkspace(), createEmptySop("d"), rina, null, 2026);
    if (statusOfVersions === "none") return base.workspace;
    const pub = { ...base.sop, status: "published" as const };
    const doc = { ...base.doc, versions: [{ id: "v1", version: "1.0", label: "Terbit", note: "", createdAt: "x", sop: pub }] };
    return { ...base.workspace, docs: { d: doc } };
  }

  it("draf tertutup: rekan satu departemen belum bisa melihat, kepala bagiannya bisa (hanya baca)", async () => {
    const { accessOf } = await import("./access");
    const ws = docWith("none");
    expect(accessOf(ws.docs.d, rina2)).toBeNull();
    expect(accessOf(ws.docs.d, dewi)).toBeNull();
    expect(accessOf(ws.docs.d, hendra)).toMatchObject({ role: "Dapat melihat", level: "supervisor" });
    expect(accessOf(ws.docs.d, agus)).toBeNull(); // kepala bagian departemen lain
    expect(accessOf(ws.docs.d, bambang)).toBeNull(); // kepala divisi belum, selama belum terbit
    expect(accessOf(ws.docs.d, rina)).toMatchObject({ role: "Pemilik", level: "explicit" });
  });

  it("setelah terbit: satu departemen dan kepala divisi bisa membaca; departemen lain tidak", async () => {
    const { accessOf, publishedSopOf, isReadOnly: ro } = await import("./access");
    const ws = docWith("published");
    expect(accessOf(ws.docs.d, rina2)).toMatchObject({ level: "published", role: "Dapat melihat" });
    expect(accessOf(ws.docs.d, bambang)).toMatchObject({ level: "published" });
    expect(accessOf(ws.docs.d, dewi)).toBeNull();
    expect(publishedSopOf(ws.docs.d)?.status).toBe("published");
    expect(ro({ account: rina2, doc: ws.docs.d, sop: publishedSopOf(ws.docs.d) ?? null })).toBe(true); // selalu hanya-baca
  });

  it("daftar Berkas tiap akun memuat bacaan departemennya, tetapi dokumen awal setelah masuk tetap milik/tugas sendiri", async () => {
    const { visibleDocs, pickStartDoc } = await import("./access");
    const ws = docWith("published");
    expect(visibleDocs(ws, rina2).map((d) => d.id)).toEqual(["d"]);
    expect(pickStartDoc(ws, rina2, null)).toBeNull(); // bukan miliknya → SOP baru, bukan nyasar ke milik rekan
  });

  it("dokumen baru: pemeriksa dan pengesah terisi otomatis (kepala bagian departemen sendiri dan kepala divisi)", () => {
    const { sop } = addNewDoc(emptyWorkspace(), createEmptySop("n"), rina, null, 2026);
    expect(sop.approval.reviewer?.accountId).toBe("u-hendra");
    expect(sop.approval.approver?.accountId).toBe("u-bambang");
    const dsop = addNewDoc(emptyWorkspace(), createEmptySop("m"), dewi, null, 2026).sop;
    expect(dsop.approval.reviewer?.accountId).toBe("u-agus");
  });
});
