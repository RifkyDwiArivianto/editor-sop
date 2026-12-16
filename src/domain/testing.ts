import { SCHEMA_VERSION, emptyExtras, emptyMeta, type Sop, type StepType } from "./sop";

type Target = string | [string, string]; // id tujuan, atau [id tujuan, label cabang]

/** Pembuat SOP ringkas untuk tes: build(["A","B"], [["s1","start",0,["s2"]], ...]) */
export function build(actors: string[], steps: [string, StepType, number, Target[]][]): Sop {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: "t",
    meta: emptyMeta(),
    ...emptyExtras(),
    actors: actors.map((name, i) => ({ id: `a${i}`, name })),
    steps: steps.map(([id, type, lane, next]) => ({
      id,
      type,
      text: id,
      actorId: `a${lane}`,
      next: next.map((n) => (typeof n === "string" ? { to: n } : { to: n[0], label: n[1] })),
    })),
  };
}

type Who = { accountId: string; name: string; title: string };

/** SOP kecil yang lolos semua pemeriksaan wajib (gerbang pengajuan), dengan tiga peran terisi. */
export function readySop(id: string, owner: Who, reviewer: Who, approver: Who): Sop {
  const base = build(["Pelaksana"], [["s1", "start", 0, ["s2"]], ["s2", "process", 0, ["s3"]], ["s3", "end", 0, []]]);
  return {
    ...base,
    id,
    meta: {
      ...base.meta,
      organization: "PT Contoh",
      unit: "Kesekretariatan",
      title: "Uji alur",
      version: "1.0",
      createdAt: "2026-12-01",
      effectiveAt: "2026-12-15",
      reviewAt: "2027-12-15",
      purpose: "Tujuan uji",
      scope: "Ruang lingkup uji",
    },
    steps: base.steps.map((s) => (s.id === "s2" ? { ...s, duration: "5 menit", controlPoint: true } : s)),
    approval: { owner, reviewer, approver },
  };
}
