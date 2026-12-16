import { describe, expect, it } from "vitest";
import { accountById, type Account } from "@/domain/accounts";
import { createEmptySop } from "@/domain/sop";
import { WORKSPACE_VERSION } from "./workspace";
import { migrateWorkspace } from "./workspaceLogic";

const rina = accountById("u-rina") as Account;
const dewi = accountById("u-dewi") as Account;

/** Bentuk workspace lama (sebelum skema 3): peran dan tahap disimpan, log per dokumen, pemilik hanya nama. */
const legacyDoc = (id: string, updatedAt: string, number = "", ownerName = "Anda") => {
  const sop = JSON.parse(JSON.stringify(createEmptySop(id)));
  sop.meta.number = number;
  return {
    id,
    title: "Lama",
    folderId: "f-keuangan",
    updatedAt,
    shared: false,
    activeDraftId: "dr1",
    drafts: [{ id: "dr1", name: "Draf 1.0", updatedAt, sop }],
    versions: [{ id: "v1", version: "1.0", label: "Final", note: "", createdAt: updatedAt, sop }],
    history: [],
    comments: [],
    stageIndex: 2,
    myRole: "Pemilik",
    ownerName,
    audit: [{ id: "au1", at: updatedAt, actor: "Anda", kind: "created", detail: "SOP dibuat" }],
    shares: [
      { id: "sh-owner", initials: "AN", name: ownerName, role: "Pemilik" },
      { id: "sh2", initials: "DL", name: "Dewi Lestari", role: "Dapat melihat" },
    ],
  };
};
const old = (docs: unknown[]) => ({
  version: 2,
  folders: [{ id: "f-keuangan", name: "Keuangan", parentId: null }],
  docs: Object.fromEntries((docs as { id: string }[]).map((d) => [d.id, d])),
});

describe("migrateWorkspace()", () => {
  it("dokumen tersimpan skema 3 (tanpa klasifikasi dan bagian diubah) diisi default saat dimuat", () => {
    const d = legacyDoc("a", "2026-03-01T00:00:00Z");
    for (const sop of [d.drafts[0].sop, d.versions[0].sop] as Record<string, any>[]) { // eslint-disable-line @typescript-eslint/no-explicit-any
      sop.schemaVersion = 3;
      delete sop.meta.classification;
      sop.revisions = [{ version: "1.0", date: "2026-01-01", description: "Terbit", createdBy: "A", approvedBy: "B" }];
    }
    const sop = migrateWorkspace(old([d]), rina).docs.a.drafts[0].sop;
    expect(sop.schemaVersion).toBe(4);
    expect(sop.meta.classification).toBe("");
    expect(sop.revisions[0].sections).toBe("");
  });

  it("memberi pemilik lewat id, nomor otomatis, dan menyalin nomor ke semua draf dan versi", () => {
    const ws = migrateWorkspace(old([legacyDoc("a", "2026-03-01T00:00:00Z")]), rina);
    const d = ws.docs.a;
    expect(ws.schemaVersion).toBe(WORKSPACE_VERSION);
    expect(d.ownerId).toBe("u-rina");
    expect(d.ownerName).toBe("Rina Maharani");
    expect(d.number).toBe("SOP/SEK/001/2026");
    expect(d.drafts[0].sop.meta.number).toBe(d.number);
    expect(d.versions[0].sop.meta.number).toBe(d.number);
    expect(d.shares[0]).toMatchObject({ accountId: "u-rina", name: "Rina Maharani", role: "Pemilik" });
    expect(ws.counters["SEK/2026"]).toBe(1);
  });

  it("izin berbagi lama yang hanya bernama dihubungkan ke akun lewat id", () => {
    const ws = migrateWorkspace(old([legacyDoc("a", "2026-03-01T00:00:00Z")]), rina);
    expect(ws.docs.a.shares[1]).toMatchObject({ accountId: "u-dewi", role: "Dapat melihat" });
    expect(ws.docs.a.shared).toBe(true);
  });

  it("bidang lama dibuang dan log per dokumen dipindah ke log global dengan id dokumen", () => {
    const ws = migrateWorkspace(old([legacyDoc("a", "2026-03-01T00:00:00Z")]), rina);
    const doc = ws.docs.a as unknown as Record<string, unknown>;
    expect(doc.stageIndex).toBeUndefined();
    expect(doc.myRole).toBeUndefined();
    expect(doc.audit).toBeUndefined();
    expect(ws.audit.find((e) => e.id === "au1")).toMatchObject({ docId: "a", number: ws.docs.a.number, kind: "created" });
  });

  it("nomor yang pernah diketik dipakai apa adanya dan tidak memakan penghitung", () => {
    const ws = migrateWorkspace(old([legacyDoc("a", "2026-03-01T00:00:00Z", "SOP-LAMA/7")]), rina);
    expect(ws.docs.a.number).toBe("SOP-LAMA/7");
    expect(ws.counters).toEqual({});
    expect(ws.audit.some((e) => e.kind === "number-assigned")).toBe(false);
  });

  it("beberapa dokumen tanpa nomor diurutkan menurut waktu ubah dan tidak bertabrakan", () => {
    const ws = migrateWorkspace(old([legacyDoc("baru", "2026-05-01T00:00:00Z"), legacyDoc("lama", "2026-02-01T00:00:00Z")]), rina);
    expect(ws.docs.lama.number).toBe("SOP/SEK/001/2026");
    expect(ws.docs.baru.number).toBe("SOP/SEK/002/2026");
  });

  it("idempoten: migrasi ulang tidak mengubah pemilik, nomor, penghitung, atau log", () => {
    const once = migrateWorkspace(old([legacyDoc("a", "2026-03-01T00:00:00Z")]), rina);
    const twice = migrateWorkspace(JSON.parse(JSON.stringify(once)), dewi);
    expect(twice.docs.a.number).toBe(once.docs.a.number);
    expect(twice.docs.a.ownerId).toBe("u-rina");
    expect(twice.counters).toEqual(once.counters);
    expect(twice.audit).toEqual(once.audit);
  });

  it("data rusak atau kosong menghasilkan workspace kosong yang valid", () => {
    expect(migrateWorkspace(null, rina).docs).toEqual({});
    expect(migrateWorkspace({ folders: 1 }, rina).schemaVersion).toBe(WORKSPACE_VERSION);
  });

  it("SOP di dalam draf yang tidak valid tidak dibuang", () => {
    const d = legacyDoc("a", "2026-03-01T00:00:00Z");
    (d.drafts[0].sop as { actors: unknown }).actors = [];
    const ws = migrateWorkspace(old([d]), rina);
    expect(ws.docs.a.drafts).toHaveLength(1);
  });

  it("id departemen lama pada konfigurasi tersimpan disamakan dengan departemen bawaan", () => {
    const raw = { ...old([]), config: { companyName: "X", numberPattern: "SOP/{unit}/{seq}/{year}", departments: [{ id: "d-keuangan", name: "Keuangan", code: "KEU" }] } };
    const ws = migrateWorkspace(raw, rina);
    expect(ws.config.departments[0]).toMatchObject({ id: "keu", folderId: "f-keuangan" });
  });
});
