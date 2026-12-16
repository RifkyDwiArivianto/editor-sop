import { describe, expect, it } from "vitest";
import { parseSop, runMigrations } from "./migrate";
import { createEmptySop } from "./sop";

describe("parseSop()", () => {
  it("menerima SOP valid (termasuk lewat JSON round-trip)", () => {
    const sop = createEmptySop("abc", "2026-12-06");
    const r = parseSop(JSON.parse(JSON.stringify(sop)));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.sop).toEqual(sop);
  });

  it("menolak data bukan objek dan berkas tanpa schemaVersion", () => {
    expect(parseSop(null).ok).toBe(false);
    expect(parseSop([]).ok).toBe(false);
    expect(parseSop({ id: "x" }).ok).toBe(false);
  });

  it("menolak skema yang lebih baru dengan pesan yang jelas", () => {
    const r = parseSop({ schemaVersion: 99 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("lebih baru");
  });

  it("menolak acuan pelaksana atau tujuan yang tidak ada, dengan pesan berbahasa Indonesia", () => {
    const sop = createEmptySop("abc");
    const bad = JSON.parse(JSON.stringify(sop));
    bad.steps[1].actorId = "hilang";
    bad.steps[0].next = [{ to: "tidak-ada" }];
    const r = parseSop(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toContain("langkah 2");
      expect(r.error).toContain("pelaksana tidak ditemukan");
      expect(r.error).toContain("tujuan langkah tidak ditemukan");
    }
  });
});

describe("runMigrations()", () => {
  it("menjalankan migrasi berurutan dan menaikkan schemaVersion", () => {
    const m = { 1: (d: Record<string, unknown>) => ({ ...d, a: 1 }), 2: (d: Record<string, unknown>) => ({ ...d, b: 2 }) };
    expect(runMigrations({ schemaVersion: 1 }, 1, 3, m)).toEqual({ schemaVersion: 3, a: 1, b: 2 });
  });
  it("gagal bila ada versi tanpa migrasi", () => {
    expect(() => runMigrations({}, 1, 2, {})).toThrow();
  });
});

describe("skema 2", () => {
  it("SOP skema 1 dinaikkan: status Draf, persetujuan dan tabel kosong, isi lama utuh", () => {
    const v1 = {
      schemaVersion: 1,
      id: "lama",
      meta: { title: "SOP lama", number: "SOP/KEU/009/2025", legalBasis: "UU 25/2009" },
      actors: [{ id: "a1", name: "Petugas" }],
      steps: [{ id: "s1", type: "start", text: "Mulai", actorId: "a1", next: [] }],
    };
    const r = parseSop(v1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.sop.schemaVersion).toBe(4);
    expect(r.sop.status).toBe("draft");
    expect(r.sop.approval).toEqual({});
    expect(r.sop.revisions).toEqual([]);
    expect(r.sop.distribution).toEqual([]);
    expect(r.sop.definitions).toEqual([]);
    expect(r.sop.relatedDocs).toEqual([]);
    expect(r.sop.meta.title).toBe("SOP lama");
    expect(r.sop.meta.number).toBe("SOP/KEU/009/2025");
    expect(r.sop.meta.legalBasis).toBe("UU 25/2009");
    expect(r.sop.meta.purpose).toBe("");
    expect(r.sop.meta.effectiveAt).toBe("");
    expect(r.sop.steps[0].controlPoint).toBeUndefined();
  });

  it("hasil migrasi stabil: dimigrasi dua kali sama dengan sekali", () => {
    const sop = createEmptySop("abc", "2026-12-10");
    const once = parseSop(JSON.parse(JSON.stringify({ ...sop, schemaVersion: 1 })));
    expect(once.ok).toBe(true);
    if (!once.ok) return;
    const twice = parseSop(JSON.parse(JSON.stringify(once.sop)));
    expect(twice.ok && twice.sop).toEqual(once.sop);
  });

  it("menolak status di luar daftar", () => {
    const bad = { ...createEmptySop("abc"), status: "rahasia" };
    expect(parseSop(JSON.parse(JSON.stringify(bad))).ok).toBe(false);
  });

  it("menolak langkah yang menunjuk dokumen terkait yang tidak ada, dan id dokumen ganda", () => {
    const base = JSON.parse(JSON.stringify(createEmptySop("abc")));
    base.steps[1].relatedDocIds = ["hilang"];
    const r1 = parseSop(base);
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.error).toContain("dokumen terkait tidak ditemukan");

    const dup = JSON.parse(JSON.stringify(createEmptySop("abc")));
    dup.relatedDocs = [{ id: "d1", name: "Form A", code: "F-01" }, { id: "d1", name: "Form B", code: "F-02" }];
    const r2 = parseSop(dup);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.error).toContain("ID dokumen terkait ganda");
  });

  it("menerima dokumen terkait yang valid dan titik kendali", () => {
    const sop = JSON.parse(JSON.stringify(createEmptySop("abc")));
    sop.relatedDocs = [{ id: "d1", name: "Formulir permohonan", code: "F-01" }];
    sop.steps[1].relatedDocIds = ["d1"];
    sop.steps[1].controlPoint = true;
    const r = parseSop(sop);
    expect(r.ok).toBe(true);
  });
});

describe("klasifikasi dan bagian diubah", () => {
  it("SOP lama tanpa bidang itu tetap valid dengan nilai kosong", () => {
    const r = parseSop({
      schemaVersion: 3,
      id: "lama",
      meta: { title: "SOP lama" },
      revisions: [{ version: "1.0", date: "2025-01-01", description: "Terbit", createdBy: "A", approvedBy: "B" }],
      actors: [{ id: "a1", name: "Petugas" }],
      steps: [],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.sop.meta.classification).toBe("");
    expect(r.sop.revisions[0].sections).toBe("");
  });
});
