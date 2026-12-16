import { describe, expect, it } from "vitest";
import { layout } from "@/domain/layout";
import { validate } from "@/domain/validate";
import { TEMPLATES, instantiate } from "./index";

describe("template sektor", () => {
  it("ada minimal 3 template dengan slug unik", () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(3);
    expect(new Set(TEMPLATES.map((t) => t.slug)).size).toBe(TEMPLATES.length);
  });

  for (const t of TEMPLATES) {
    it(`${t.slug}: tanpa kesalahan struktur; hanya informasi instansi yang perlu diisi pengguna`, () => {
      const issues = validate(t.sop);
      const open = ["meta-missing", "approval-reviewer", "approval-approver"];
      expect(issues.filter((i) => i.severity === "error" && !open.includes(i.code))).toEqual([]);
      const advice = ["no-control-point", "recording-empty", "distribution-empty", "legal-basis-empty"];
      expect(issues.every((i) => open.includes(i.code) || advice.includes(i.code))).toBe(true);
    });

    it(`${t.slug}: layout rapi (sel unik, panah ortogonal, di dalam kanvas)`, () => {
      const l = layout(t.sop, { laneWidth: 200 });
      const cells = Object.values(l.nodes).map((n) => `${n.row}:${n.lane}`);
      expect(new Set(cells).size).toBe(cells.length);
      for (const e of l.edges) {
        for (let i = 1; i < e.points.length; i++) {
          const [p, q] = [e.points[i - 1], e.points[i]];
          expect(p.x === q.x || p.y === q.y).toBe(true);
        }
        for (const p of e.points) {
          expect(p.x).toBeGreaterThanOrEqual(0);
          expect(p.x).toBeLessThanOrEqual(l.width);
          expect(p.y).toBeLessThanOrEqual(l.height);
        }
      }
    });
  }

  it("instantiate() membuat dokumen baru yang independen dari template", () => {
    const t = TEMPLATES[0];
    const a = instantiate(t, "2026-12-06");
    const b = instantiate(t, "2026-12-06");
    expect(a.id).not.toBe(b.id);
    expect(a.id).not.toBe(t.sop.id);
    expect(a.meta.createdAt).toBe("2026-12-06");
    a.steps[0].text = "diubah";
    expect(t.sop.steps[0].text).toBe("Mulai");
  });
});
