import { describe, expect, it } from "vitest";
import { addActor, addBranch, addStep, changeStepType, duplicateStep, moveStep, moveStepTo, removeActor, removeBranch, removeStep } from "./ops";
import { SopSchema } from "./sop";
import { build } from "./testing";

const linear = () => build(["A", "B"], [["s1", "start", 0, ["s2"]], ["s2", "process", 0, ["s3"]], ["s3", "end", 1, []]]);

describe("ops", () => {
  it("addStep menyisipkan di tengah rantai (acuan -> baru -> tujuan lama)", () => {
    const { sop, id } = addStep(linear(), "s2");
    const byId = Object.fromEntries(sop.steps.map((s) => [s.id, s]));
    expect(sop.steps.map((s) => s.id)).toEqual(["s1", "s2", id, "s3"]);
    expect(byId.s2.next).toEqual([{ to: id }]);
    expect(byId[id].next).toEqual([{ to: "s3" }]);
    expect(SopSchema.safeParse(sop).success).toBe(true);
  });

  it("addStep setelah keputusan mengisi cabang kosong pertama", () => {
    const base = changeStepType(linear(), "s2", "decision");
    const { sop, id } = addStep(base, "s2");
    expect(sop.steps.find((s) => s.id === "s2")!.next[1]).toMatchObject({ label: "Tidak" });
    expect(sop.steps.find((s) => s.id === "s2")!.next.some((n) => n.to === id)).toBe(true);
  });

  it("changeStepType ke keputusan selalu menghasilkan minimal dua cabang berlabel", () => {
    const s = changeStepType(linear(), "s2", "decision").steps[1];
    expect(s.next).toHaveLength(2);
    expect(s.next.every((n) => n.label)).toBe(true);
    expect(s.next[0].to).toBe("s3");
  });

  it("changeStepType ke selesai menghapus tujuan; ke proses menyisakan satu tujuan tanpa label", () => {
    expect(changeStepType(linear(), "s2", "end").steps[1].next).toEqual([]);
    const dec = changeStepType(linear(), "s2", "decision");
    expect(changeStepType(dec, "s2", "process").steps[1].next).toEqual([{ to: "s3" }]);
  });

  it("removeBranch tidak turun di bawah dua cabang", () => {
    let sop = changeStepType(linear(), "s2", "decision");
    sop = addBranch(sop, "s2");
    expect(sop.steps[1].next).toHaveLength(3);
    sop = removeBranch(removeBranch(sop, "s2", 2), "s2", 1);
    expect(sop.steps[1].next).toHaveLength(2);
  });

  it("removeStep menyambung panah masuk ke tujuan tunggalnya", () => {
    const sop = removeStep(linear(), "s2");
    expect(sop.steps.map((s) => s.id)).toEqual(["s1", "s3"]);
    expect(sop.steps[0].next).toEqual([{ to: "s3" }]);
    expect(SopSchema.safeParse(sop).success).toBe(true);
  });

  it("removeStep pada keputusan melepas panah masuk; menghapus tujuan tanpa sambungan mengosongkan cabangnya", () => {
    const base = build(["A"], [
      ["s1", "start", 0, ["d"]],
      ["d", "decision", 0, [["p", "Ya"], ["e", "Tidak"]]],
      ["p", "process", 0, ["e"]],
      ["e", "end", 0, []],
    ]);
    expect(removeStep(base, "d").steps[0].next).toEqual([]);
    // p punya satu tujuan (e): cabang "Ya" disambung langsung ke e
    expect(removeStep(base, "p").steps[1].next[0]).toEqual({ to: "e", label: "Ya" });
    // e (Selesai) tidak punya tujuan: cabang "Tidak" dikosongkan, panah p dilepas
    const noEnd = removeStep(base, "e");
    expect(noEnd.steps[1].next[1]).toEqual({ to: "", label: "Tidak" });
    expect(noEnd.steps[2].next).toEqual([]);
    expect(SopSchema.safeParse(noEnd).success).toBe(true);
  });

  it("removeActor memindahkan langkahnya ke pelaksana tetangga dan menolak menghapus yang terakhir", () => {
    const sop = removeActor(linear(), "a1");
    expect(sop.actors).toHaveLength(1);
    expect(sop.steps.every((s) => s.actorId === "a0")).toBe(true);
    expect(removeActor(sop, "a0")).toBe(sop);
  });

  it("moveStep menukar urutan; duplicateStep menaruh salinan tanpa sambungan di bawah aslinya", () => {
    expect(moveStep(linear(), "s2", -1).steps.map((s) => s.id)).toEqual(["s2", "s1", "s3"]);
    const { sop, id } = duplicateStep(linear(), "s2");
    expect(sop.steps[2].id).toBe(id);
    expect(sop.steps[2].next).toEqual([]);
  });

  it("addActor memberi nama berurutan", () => {
    expect(addActor(linear()).actors[2].name).toBe("Pelaksana 3");
  });

  it("moveStepTo memindahkan ke posisi akhir yang diminta dan membatasi di ujung", () => {
    expect(moveStepTo(linear(), "s1", 1).steps.map((s) => s.id)).toEqual(["s2", "s1", "s3"]);
    expect(moveStepTo(linear(), "s3", 0).steps.map((s) => s.id)).toEqual(["s3", "s1", "s2"]);
    expect(moveStepTo(linear(), "s1", 99).steps.map((s) => s.id)).toEqual(["s2", "s3", "s1"]);
    const same = linear();
    expect(moveStepTo(same, "s2", 1)).toBe(same);
    expect(moveStepTo(same, "tidak-ada", 0)).toBe(same);
  });
});
