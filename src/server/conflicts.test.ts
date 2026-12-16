import { describe, expect, it } from "vitest";
import { SAMPLE_ACCOUNTS } from "@/domain/accounts";
import { readySop } from "@/domain/testing";
import type { Sop } from "@/domain/sop";
import * as act from "@/store/docActions";
import { addNewDoc, emptyWorkspace, type WorkspaceState } from "@/store/workspace";
import { checkConflicts } from "./conflicts";

const [rina, hendra, , , bambang] = SAMPLE_ACCOUNTS;
const who = (a: (typeof SAMPLE_ACCOUNTS)[number]) => ({ accountId: a.id, name: a.name, title: a.title });
const lead = (id: string, tweak: (s: Sop) => Sop): Sop => tweak(readySop(id, who(rina), who(hendra), who(bambang)));

/** menaruh SOP yang sudah terbit di workspace */
function withPublished(ws: WorkspaceState, id: string, tweak: (s: Sop) => Sop): WorkspaceState {
  let cur = addNewDoc(ws, lead(id, tweak), rina, null, 2026).workspace;
  const run = (r: ReturnType<typeof act.submitForReview>) => { if (!r.ok) throw new Error(r.error); cur = r.workspace; };
  const sopOf = () => cur.docs[id].drafts.find((d) => d.id === cur.docs[id].activeDraftId)!.sop;
  run(act.submitForReview({ ws: cur, sop: sopOf(), actor: rina }));
  run(act.decide({ ws: cur, sop: sopOf(), actor: hendra }, "approve"));
  run(act.decide({ ws: cur, sop: sopOf(), actor: bambang }, "approve"));
  return cur;
}

const titled = (title: string, extra: Partial<Sop["meta"]> = {}) => (s: Sop): Sop => ({ ...s, meta: { ...s.meta, title, ...extra } });

describe("deteksi tumpang tindih", () => {
  const base = withPublished(emptyWorkspace(), "a", titled("Penanganan surat masuk dan disposisi", { purpose: "Mengatur penerimaan surat masuk dan disposisi pimpinan", scope: "Seluruh surat masuk perusahaan" }));
  const candidate = lead("b", titled("Penanganan Surat Masuk", { purpose: "Mengatur penerimaan surat masuk dan disposisi", scope: "Surat masuk perusahaan" }));

  it("menandai SOP terbit yang judul dan lingkupnya mirip, tanpa membocorkan isi", () => {
    const report = checkConflicts(base, "b", candidate);
    expect(report.similar).toHaveLength(1);
    expect(report.similar[0].reasons).toContain("Judul mirip");
    expect(Object.keys(report.similar[0]).sort()).toEqual(["number", "reasons", "score", "title", "unit", "version"]);
  });

  it("tidak menandai SOP yang topiknya berbeda, walau pelaksananya sama", () => {
    const other = lead("c", titled("Pengajuan cuti karyawan", { purpose: "Mengatur permohonan cuti tahunan", scope: "Seluruh karyawan tetap" }));
    expect(checkConflicts(base, "c", other).similar).toEqual([]);
  });

  it("tidak membandingkan dengan dirinya sendiri dan mengabaikan yang belum terbit", () => {
    expect(checkConflicts(base, "a", candidate).similar).toEqual([]);
    const draftOnly = addNewDoc(emptyWorkspace(), lead("d", titled("Penanganan surat masuk")), rina, null, 2026).workspace;
    expect(checkConflicts(draftOnly, "b", candidate).similar).toEqual([]);
  });

  it("memeriksa rujukan nomor SOP: berlaku, belum terbit, dan tidak ditemukan", () => {
    const live = base.docs.a.number;
    const drafted = addNewDoc(base, lead("e", titled("SOP lain")), rina, null, 2026);
    const text = `Terkait ${live}, ${drafted.workspace.docs.e.number}, dan SOP/XXX/999/2026.`;
    const report = checkConflicts(drafted.workspace, "b", { ...candidate, meta: { ...candidate.meta, relations: text } });
    expect(Object.fromEntries(report.references.map((r) => [r.number, r.state]))).toEqual({
      [live.toUpperCase()]: "berlaku",
      [drafted.workspace.docs.e.number.toUpperCase()]: "tidak-berlaku",
      "SOP/XXX/999/2026": "tidak-ditemukan",
    });
  });
});
