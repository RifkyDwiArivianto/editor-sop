import { describe, expect, it } from "vitest";
import { addStep, changeStepType, removeActor, renameActor, setBranch, updateMeta, updateStep } from "./ops";
import { createEmptySop } from "./sop";
import { build } from "./testing";
import { REQUIRED_META, partitionIssues, validate } from "./validate";

const codes = (issues: ReturnType<typeof validate>) => issues.map((i) => i.code);
/** Struktur sehat; waktu langkah terisi. Identitas dan persetujuan sengaja dikosongkan (diisi pengguna). */
const good = () => {
  const sop = build(["A", "B"], [
    ["s1", "start", 0, ["d"]],
    ["d", "decision", 0, [["p", "Ya"], ["e", "Tidak"]]],
    ["p", "process", 1, ["e"]],
    ["e", "end", 0, []],
  ]);
  return { ...sop, steps: sop.steps.map((s) => (s.type === "process" || s.type === "decision" ? { ...s, duration: "5 menit" } : s)) };
};
/** Isian pengguna yang dibutuhkan gerbang pengajuan, selain bidang wajib identitas. */
const APPROVAL_CODES = ["approval-reviewer", "approval-approver", "revision-description"];

describe("validate()", () => {
  it("SOP yang sehat hanya menyisakan isian pengguna: identitas wajib dan pemilihan pemeriksa/pengesah", () => {
    const issues = validate(good());
    expect(issues.filter((i) => i.code === "meta-missing").map((i) => i.field)).toEqual(REQUIRED_META.map((m) => m.key));
    const errors = issues.filter((i) => i.severity === "error" && i.code !== "meta-missing");
    expect(errors.every((i) => APPROVAL_CODES.includes(i.code))).toBe(true);
  });

  it("tanpa kesalahan bidang wajib bila informasi wajib terisi; sisanya hanya persetujuan dan anjuran", () => {
    let sop = good();
    for (const m of REQUIRED_META) sop = updateMeta(sop, { [m.key]: "x" });
    const issues = validate(sop);
    expect(issues.some((i) => i.code === "meta-missing")).toBe(false);
    expect(issues.filter((i) => i.severity === "error").every((i) => APPROVAL_CODES.includes(i.code))).toBe(true);
    expect(issues.filter((i) => i.severity === "warning").map((i) => i.code).sort()).toEqual(
      ["distribution-empty", "legal-basis-empty", "no-control-point", "recording-empty"],
    );
  });

  it("langkah tanpa pelaksana bernama", () => {
    const sop = renameActor(good(), "a1", "  ");
    const issues = validate(sop).filter((i) => i.code === "actor-unnamed");
    expect(issues.map((i) => i.stepId)).toEqual(["p"]);
  });

  it("keputusan tanpa cabang, tanpa label, atau tanpa tujuan", () => {
    const base = good();
    const noLabel = { ...base, steps: base.steps.map((s) => (s.id === "d" ? { ...s, next: [{ to: "p" }, { to: "e", label: "Tidak" }] } : s)) };
    expect(codes(validate(noLabel))).toContain("decision-label");
    const noTarget = setBranch(base, "d", 1, { to: "" });
    expect(codes(validate(noTarget))).toContain("decision-target");
    const oneBranch = { ...base, steps: base.steps.map((s) => (s.id === "d" ? { ...s, next: [{ to: "p", label: "Ya" }] } : s)) };
    expect(codes(validate(oneBranch))).toContain("decision-branches");
  });

  it("lebih dari satu Mulai, tanpa Mulai, dan tanpa Selesai", () => {
    expect(codes(validate(changeStepType(good(), "p", "start")))).toContain("multiple-start");
    expect(codes(validate(changeStepType(good(), "s1", "process")))).toContain("no-start");
    expect(codes(validate(changeStepType(changeStepType(good(), "e", "process"), "p", "process")))).toContain("no-end");
  });

  it("simbol terputus: tanpa langkah berikutnya dan tidak terjangkau dari Mulai", () => {
    const r = addStep(good(), null, "process"); // langkah baru, tanpa sambungan
    const issues = validate(r.sop);
    expect(issues.filter((i) => i.stepId === r.id).map((i) => i.code).sort()).toEqual(["no-next", "step-duration", "step-empty-text", "unreachable"]);
  });

  it("loop mundur tidak dianggap terputus", () => {
    const sop = build(["A"], [
      ["s1", "start", 0, ["p"]],
      ["p", "process", 0, ["d"]],
      ["d", "decision", 0, [["e", "Ya"], ["p", "Tidak"]]],
      ["e", "end", 0, []],
    ]);
    const structural = validate(sop).filter((i) => i.severity === "error" && !i.code.startsWith("meta-") && !APPROVAL_CODES.includes(i.code) && i.code !== "step-duration");
    expect(structural).toEqual([]);
  });

  it("uraian kosong adalah kesalahan (menahan pengajuan); kesalahan didahulukan dalam urutan", () => {
    const sop = updateStep(good(), "p", { text: "" });
    const issues = validate(sop);
    expect(issues.find((i) => i.code === "step-empty-text")?.severity).toBe("error");
    const firstWarning = issues.findIndex((i) => i.severity === "warning");
    expect(issues.slice(firstWarning).every((i) => i.severity === "warning")).toBe(true);
  });

  it("SOP awal bawaan editor tidak punya kesalahan struktur (hanya isian yang belum dilengkapi)", () => {
    const open = validate(createEmptySop("x")).filter((i) => i.severity === "error");
    expect(open.every((i) => i.code === "meta-missing" || i.code === "step-duration" || APPROVAL_CODES.includes(i.code))).toBe(true);
    expect(validate(removeActor(createEmptySop("x"), "zzz")).length).toBeGreaterThan(0);
  });

  it("partitionIssues memisahkan syarat wajib terbit (tier publish) dari saran audit (tier audit)", () => {
    const { publishErrors, auditSuggestions } = partitionIssues(validate(good()));
    expect(publishErrors.length).toBeGreaterThan(0);
    expect(publishErrors.every((i) => i.severity === "error" && i.tier === "publish")).toBe(true);
    expect(auditSuggestions.every((i) => i.severity === "warning" && i.tier === "audit")).toBe(true);
    expect(auditSuggestions.map((i) => i.code)).toContain("no-control-point");
  });

  it("urutan tanggal: pembuatan <= revisi <= efektif < tinjau ulang; hanya peringatan, nilai bukan tanggal diabaikan", () => {
    const dateWarn = (patch: Record<string, string>) => {
      const issues = validate(updateMeta(good(), patch)).filter((i) => i.code === "date-order");
      expect(issues.every((i) => i.severity === "warning")).toBe(true);
      return issues.map((i) => i.field);
    };
    expect(dateWarn({ createdAt: "2026-01-10", effectiveAt: "2026-01-20", reviewAt: "2027-01-20" })).toEqual([]);
    expect(dateWarn({ createdAt: "2026-01-10", revisedAt: "2026-01-10", effectiveAt: "2026-01-10" })).toEqual([]);
    expect(dateWarn({ createdAt: "2026-02-01", effectiveAt: "2026-01-20" })).toEqual(["effectiveAt"]);
    expect(dateWarn({ createdAt: "2026-01-01", revisedAt: "2026-03-01", effectiveAt: "2026-02-01" })).toEqual(["effectiveAt"]);
    expect(dateWarn({ effectiveAt: "2026-05-01", reviewAt: "2026-05-01" })).toEqual(["reviewAt"]);
    expect(dateWarn({ createdAt: "2026-06-01", reviewAt: "2026-01-01" })).toEqual(["reviewAt"]);
    expect(dateWarn({ createdAt: "x", effectiveAt: "2026-01-20", reviewAt: "kapan-kapan" })).toEqual([]);
  });
});
