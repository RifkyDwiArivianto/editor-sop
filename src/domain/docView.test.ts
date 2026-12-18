import { describe, expect, it } from "vitest";
import { docInfo, resolveView, DEFAULT_VIEW } from "./docView";
import { createEmptySop, type Sop } from "./sop";

const withActors = (n: number, view?: Sop["view"]): Sop => {
  const s = createEmptySop("t");
  const actors = Array.from({ length: n }, (_, i) => ({ id: `a${i}`, name: `P${i}` }));
  return { ...s, actors, steps: [], view };
};
/** SOP dengan satu langkah yang memuat Keterangan, supaya kolom Keterangan dipakai. */
const withNote = (n: number, view?: Sop["view"]): Sop => {
  const s = withActors(n, view);
  return { ...s, steps: [{ id: "s1", type: "process", text: "x", actorId: "a0", next: [], note: "Catatan" }] };
};

describe("resolveView", () => {
  it("memakai bawaan bila kosong", () => {
    expect(resolveView(undefined)).toEqual(DEFAULT_VIEW);
  });
  it("menggabungkan sebagian pengaturan, termasuk bagian show", () => {
    const v = resolveView({ fontPt: 11, show: { signature: false } });
    expect(v.fontPt).toBe(11);
    expect(v.show.signature).toBe(false);
    expect(v.show.kop).toBe(true);
  });
});

describe("docInfo", () => {
  it("orientasi otomatis: potret untuk 1-2 pelaksana, lanskap untuk 3 atau lebih", () => {
    expect(docInfo(withActors(2)).orient).toBe("portrait");
    expect(docInfo(withActors(3)).orient).toBe("landscape");
  });
  it("orientasi manual menimpa otomatis", () => {
    expect(docInfo(withActors(5, { orientation: "portrait" })).orient).toBe("portrait");
    expect(docInfo(withActors(1, { orientation: "landscape" })).orient).toBe("landscape");
  });
  it("potret dengan kolom Mutu baku membatasi huruf maksimal 10 pt", () => {
    const i = docInfo(withActors(2, { fontPt: 12 }));
    expect(i.maxPt).toBe(10);
    expect(i.pt).toBe(10);
    expect(docInfo(withActors(2, { fontPt: 12, show: { quality: false } })).pt).toBe(10); // kolom Mutu baku tidak bisa dimatikan
    expect(docInfo(withActors(3, { fontPt: 12 })).pt).toBe(12); // lanskap boleh 12 pt
  });
  it("tabel tidak melebihi lebar halaman pada pengaturan bawaan", () => {
    for (const n of [1, 2, 3, 4, 6]) {
      const i = docInfo(withActors(n));
      expect(i.cols.tableW).toBeLessThanOrEqual(i.pw - 88 + 1);
      expect(i.overflow).toBe(false);
    }
  });
  it("mematikan kolom melebarkan Uraian, bukan lajur melebihi batas", () => {
    const a = docInfo(withNote(2));
    const b = docInfo(withNote(2, { show: { quality: false, note: false } }));
    expect(b.cols.uraian).toBeGreaterThan(a.cols.uraian);
    expect(b.cols.lane).toBeLessThanOrEqual(130);
  });
  it("kolom Keterangan yang kosong di semua langkah otomatis tidak dipakai", () => {
    expect(docInfo(withActors(2)).cols.note).toBe(0);
    expect(docInfo(withNote(2)).cols.note).toBeGreaterThan(0);
  });
  it("potret dengan banyak pelaksana ditandai sempit atau meluber", () => {
    const i = docInfo(withActors(8, { orientation: "portrait" }));
    expect(i.narrow).toBe(true);
  });
});
