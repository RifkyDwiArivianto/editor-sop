import { describe, expect, it } from "vitest";
import { labelMetrics, layout, type Layout } from "./layout";
import { wrapLines } from "./text";
import { build } from "./testing";

/** Invarian yang harus berlaku untuk semua hasil layout. */
function assertSane(l: Layout) {
  const cells = new Set<string>();
  for (const n of Object.values(l.nodes)) {
    const key = `${n.row}:${n.lane}`;
    expect(cells.has(key), `sel ${key} terisi dua simbol`).toBe(false);
    cells.add(key);
    expect(n.x).toBeGreaterThanOrEqual(l.lanes[n.lane].x);
    expect(n.x + n.w).toBeLessThanOrEqual(l.lanes[n.lane].x + l.laneWidth);
  }
  for (const e of l.edges) {
    for (let i = 1; i < e.points.length; i++) {
      const [p, q] = [e.points[i - 1], e.points[i]];
      expect(p.x === q.x || p.y === q.y, `segmen ${e.from}->${e.to} tidak ortogonal`).toBe(true);
    }
    for (const p of e.points) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(l.width);
    }
  }
}

describe("layout()", () => {
  it("alur linear: baris naik satu-satu, panah lurus", () => {
    const l = layout(build(["A"], [["s1", "start", 0, ["s2"]], ["s2", "process", 0, ["s3"]], ["s3", "end", 0, []]]));
    expect([l.nodes.s1.row, l.nodes.s2.row, l.nodes.s3.row]).toEqual([0, 1, 2]);
    expect(l.edges).toHaveLength(2);
    expect(l.edges.every((e) => e.points.length === 2 && !e.back)).toBe(true);
    assertSane(l);
  });

  it("keputusan yang menyatu kembali: baris penyatuan = cabang terdalam + 1", () => {
    const sop = build(["A", "B"], [
      ["s1", "start", 0, ["d"]],
      ["d", "decision", 0, [["p1", "Ya"], ["p2", "Tidak"]]],
      ["p1", "process", 0, ["e"]],
      ["p2", "process", 1, ["e"]],
      ["e", "end", 0, []],
    ]);
    const l = layout(sop);
    expect(l.nodes.p1.row).toBe(2);
    expect(l.nodes.p2.row).toBe(2);
    expect(l.nodes.e.row).toBe(3);
    expect(l.edges.filter((e) => e.label).map((e) => e.label).sort()).toEqual(["Tidak", "Ya"]);
    assertSane(l);
  });

  it("loop mundur: sisi mundur ditandai dan tidak mengubah baris", () => {
    const sop = build(["A"], [
      ["s1", "start", 0, ["p"]],
      ["p", "process", 0, ["d"]],
      ["d", "decision", 0, [["e", "Ya"], ["p", "Tidak"]]],
      ["e", "end", 0, []],
    ]);
    const l = layout(sop);
    expect([l.nodes.s1.row, l.nodes.p.row, l.nodes.d.row, l.nodes.e.row]).toEqual([0, 1, 2, 3]);
    const backEdges = l.edges.filter((e) => e.back);
    expect(backEdges).toHaveLength(1);
    expect(backEdges[0]).toMatchObject({ from: "d", to: "p" });
    assertSane(l);
  });

  it("beberapa simbol Selesai di lajur berbeda", () => {
    const sop = build(["A", "B", "C"], [
      ["s1", "start", 0, ["d"]],
      ["d", "decision", 0, [["e1", "Ya"], ["e2", "Tidak"]]],
      ["e1", "end", 1, []],
      ["e2", "end", 2, []],
    ]);
    const l = layout(sop);
    expect(l.nodes.e1.row).toBe(2);
    expect(l.nodes.e2.row).toBe(2);
    expect(l.nodes.e1.lane).toBe(1);
    expect(l.nodes.e2.lane).toBe(2);
    assertSane(l);
  });

  it("dua simbol di lajur dan baris yang sama: yang kedua turun satu baris", () => {
    const sop = build(["A"], [
      ["s1", "start", 0, ["p1", "p2"]],
      ["p1", "process", 0, []],
      ["p2", "process", 0, []],
    ]);
    const l = layout(sop);
    expect(l.nodes.p1.row).toBe(1);
    expect(l.nodes.p2.row).toBe(2);
    assertSane(l);
  });

  it("panah melompati baris lewat koridor, tetap ortogonal", () => {
    const sop = build(["A", "B"], [
      ["s1", "start", 0, ["p1", "e"]],
      ["p1", "process", 0, ["p2"]],
      ["p2", "process", 0, ["e"]],
      ["e", "end", 1, []],
    ]);
    const l = layout(sop);
    expect(l.nodes.e.row).toBe(3);
    const skip = l.edges.find((e) => e.from === "s1" && e.to === "e")!;
    expect(skip.points.length).toBeGreaterThan(4);
    assertSane(l);
  });

  it("langkah tanpa sambungan dan tujuan tidak valid tidak membuat layout rusak", () => {
    const sop = build(["A"], [
      ["s1", "start", 0, ["hilang", "s1"]],
      ["x", "process", 0, []],
    ]);
    const l = layout(sop);
    expect(l.edges).toHaveLength(0);
    expect(l.nodes.s1.row).not.toBe(l.nodes.x.row);
    assertSane(l);
  });

  it("SOP tanpa langkah menghasilkan kanvas berisi header saja", () => {
    const l = layout({ ...build(["A"], []), steps: [] });
    expect(l.rows).toHaveLength(0);
    expect(l.height).toBe(l.headerHeight);
  });

  it("rowHeights memperbesar baris dan menggeser baris berikutnya", () => {
    const sop = build(["A"], [["s1", "start", 0, ["s2"]], ["s2", "end", 0, []]]);
    const a = layout(sop);
    const b = layout(sop, { rowHeights: [200] });
    expect(b.rows[0].height).toBe(200);
    expect(b.rows[1].top - a.rows[1].top).toBe(200 - a.rows[0].height);
    assertSane(b);
  });

  it("label cabang dari satu keputusan tidak menumpuk di titik yang sama", () => {
    const sop = build(["A", "B", "C"], [
      ["s1", "start", 2, ["d"]],
      ["d", "decision", 2, [["p1", "Ya"], ["p2", "Tidak"], ["p3", "Revisi"]]],
      ["p1", "process", 1, []],
      ["p2", "process", 0, []],
      ["p3", "process", 2, []],
    ]);
    const l = layout(sop);
    const pts = l.edges.filter((e) => e.from === "d" && e.labelAt).map((e) => e.labelAt!);
    expect(pts).toHaveLength(3);
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++)
        expect(Math.abs(pts[i].x - pts[j].x) >= 30 || Math.abs(pts[i].y - pts[j].y) >= 11, `label ${i} dan ${j} bertumpuk`).toBe(true);
    assertSane(l);
  });

  it("dua cabang keputusan ke lajur yang sama: satu lurus ke bawah, satu keluar dari sisi kanan lewat koridor", () => {
    const sop = build(["A", "B"], [
      ["s1", "start", 0, ["d"]],
      ["d", "decision", 0, [["p1", "Ya"], ["p2", "Tidak"]]],
      ["p1", "process", 0, ["e"]],
      ["p2", "process", 0, ["e"]],
      ["e", "end", 1, []],
    ]);
    const l = layout(sop);
    const ya = l.edges.find((e) => e.to === "p1")!;
    const tidak = l.edges.find((e) => e.to === "p2")!;
    expect(ya.points).toHaveLength(2); // lurus
    const d = l.nodes.d;
    expect(tidak.points[0]).toEqual({ x: d.x + d.w, y: d.y + d.h / 2 }); // sisi kanan
    expect(tidak.points[1].y).toBe(tidak.points[0].y);
    expect(tidak.points[1].x).toBeLessThan(l.laneWidth); // koridor masih di dalam lajur
    expect(Math.abs(ya.labelAt!.y - tidak.labelAt!.y) >= 11 || Math.abs(ya.labelAt!.x - tidak.labelAt!.x) >= 30).toBe(true);
    assertSane(l);
  });

  it("dokumen cetak: tinggi simbol mengikuti teks, tidak ada baris yang terpotong", () => {
    const sop = build(["A"], [["s1", "start", 0, ["p"]], ["p", "process", 0, ["d"]], ["d", "decision", 0, [["e", "Ya"]]], ["e", "end", 0, []]]);
    const long = "Verifikasi berkas pengajuan dan kelengkapan lampiran serta tunggakan LPJ pemohon sebelum diteruskan";
    sop.steps[1].text = long;
    sop.steps[2].text = "Apakah nominal pengajuan melebihi batas kewenangan Kepala Bagian?";
    const opts = { laneWidth: 140, compact: true, labeled: true, labelFontSize: 9, nodeWidth: 112 };
    const l = layout(sop, opts);
    const base = layout(build(["A"], [["s1", "start", 0, ["p"]], ["p", "process", 0, ["e"]], ["e", "end", 0, []]]), opts);
    expect(l.nodes.p.h).toBeGreaterThan(base.nodes.p.h);
    for (const id of ["p", "d"]) {
      const n = l.nodes[id];
      const { maxChars, lineH } = labelMetrics(n.type, n.w, 9);
      const lines = wrapLines(sop.steps.find((s) => s.id === id)!.text, maxChars, 99);
      expect(lines.join(" ")).not.toContain("…");
      expect(lines.length * lineH).toBeLessThanOrEqual(n.h - 8);
      expect(l.rows[n.row].height).toBeGreaterThanOrEqual(n.h);
    }
    assertSane(l);
  });
});
