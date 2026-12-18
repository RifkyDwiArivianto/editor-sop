import { describe, expect, it } from "vitest";
import { accountById, type Account } from "@/domain/accounts";
import { readySop } from "@/domain/testing";
import * as act from "@/store/docActions";
import { addNewDoc, emptyWorkspace, type WorkspaceState } from "@/store/workspace";
import { rebindPendingDeciders } from "./rebind";

const A = (id: string) => accountById(id) as Account;
const dewi = A("u-dewi"); // staf Keuangan, pemilik SOP
const agus = A("u-agus"); // Manager Keuangan (pemeriksa)
const hendra = A("u-hendra"); // Manager Kesekretariatan
const bambang = A("u-bambang"); // Direktur (pengesah)
const admin: Account = { id: "u-admin", name: "Admin", title: "Administrator", role: "kepala-divisi", departmentId: null, isAdmin: true };
const person = (a: Account) => ({ accountId: a.id, name: a.name, title: a.title });
const newAccount = (id: string, role: Account["role"], departmentId: string | null, extra: Partial<Account> = {}): Account => ({ id, name: `Baru ${id}`, title: "Pengganti", role, departmentId, ...extra });

/** SOP Dewi yang sedang menunggu pemeriksa (Agus) */
function inReview(): { ws: WorkspaceState; sop: Parameters<typeof act.decide>[0]["sop"] } {
  const base = addNewDoc(emptyWorkspace(), readySop("d1", person(dewi), person(agus), person(bambang)), dewi, null, 2026);
  const res = act.submitForReview({ ws: base.workspace, sop: base.sop, actor: dewi });
  if (!res.ok) throw new Error(res.error);
  return { ws: res.workspace, sop: res.sop ?? base.sop };
}
const sopOf = (ws: WorkspaceState) => ws.docs.d1.drafts.find((d) => d.id === ws.docs.d1.activeDraftId)!.sop;

describe("rebindPendingDeciders()", () => {
  it("pemeriksa nonaktif digantikan Manager baru di departemen yang sama; Manager baru bisa langsung memutuskan", () => {
    const { ws } = inReview();
    const agus2 = newAccount("u-agus2", "kepala-bagian", "keu");
    const out = rebindPendingDeciders(ws, [dewi, bambang, agus2, admin], admin);
    expect(out.rebound).toEqual([{ docId: "d1", stage: "review", from: agus.name, to: agus2.name }]);
    const sop = sopOf(out.workspace);
    expect(sop.status).toBe("review");
    expect(sop.approval.reviewer?.accountId).toBe(agus2.id);
    const shares = out.workspace.docs.d1.shares;
    expect(shares.some((s) => s.accountId === agus.id)).toBe(false);
    expect(shares.some((s) => s.accountId === agus2.id && s.role === "Dapat melihat")).toBe(true);
    expect(out.workspace.audit.some((e) => e.kind === "decider-replaced" && e.docId === "d1" && e.actorId === admin.id)).toBe(true);
    const decided = act.decide({ ws: out.workspace, sop, actor: agus2 }, "approve");
    expect(decided.ok, decided.ok ? "" : decided.error).toBe(true);
    // pemeriksa lama tidak lagi boleh
    expect(act.decide({ ws: out.workspace, sop, actor: agus }, "approve").ok).toBe(false);
  });

  it("peran lain atau departemen lain TIDAK boleh menggantikan (diuji satu per satu): SOP tetap menunggu", () => {
    const { ws, sop } = inReview();
    const decoys = [
      hendra, // Manager, tetapi departemen lain
      bambang, // Direktur
      newAccount("u-staf", "staf", "keu"), // staf departemen yang sama
      newAccount("u-admin2", "kepala-bagian", "keu", { isAdmin: true }), // admin berperan Manager
    ];
    for (const decoy of decoys) {
      const out = rebindPendingDeciders(ws, [dewi, decoy], admin);
      expect(out.rebound, decoy.id).toEqual([]);
      expect(out.waiting, decoy.id).toEqual(["d1"]);
      expect(sopOf(out.workspace).approval.reviewer?.accountId).toBe(agus.id);
      expect(act.decide({ ws: out.workspace, sop, actor: decoy }, "approve").ok, decoy.id).toBe(false);
    }
  });

  it("lebih dari satu kandidat: tidak dipilihkan sepihak", () => {
    const { ws } = inReview();
    const out = rebindPendingDeciders(ws, [dewi, bambang, newAccount("u-a", "kepala-bagian", "keu"), newAccount("u-b", "kepala-bagian", "keu")], admin);
    expect(out.rebound).toEqual([]);
    expect(out.waiting).toEqual(["d1"]);
  });

  it("pengesah nonaktif digantikan Direktur baru, bukan Manager", () => {
    const { ws, sop } = inReview();
    const approved = act.decide({ ws, sop, actor: agus }, "approve");
    if (!approved.ok) throw new Error(approved.error);
    expect(sopOf(approved.workspace).status).toBe("approved");

    for (const decoy of [hendra, newAccount("u-m", "kepala-bagian", "keu")]) {
      const onlyManager = rebindPendingDeciders(approved.workspace, [dewi, decoy], admin);
      expect(onlyManager.waiting, decoy.id).toEqual(["d1"]);
      expect(onlyManager.rebound, decoy.id).toEqual([]);
    }

    const direktur = newAccount("u-dir2", "kepala-divisi", null);
    const out = rebindPendingDeciders(approved.workspace, [dewi, agus, direktur], admin);
    expect(out.rebound).toEqual([{ docId: "d1", stage: "approval", from: bambang.name, to: direktur.name }]);
    expect(sopOf(out.workspace).approval.approver?.accountId).toBe(direktur.id);
    expect(out.workspace.docs.d1.shares.some((s) => s.accountId === direktur.id)).toBe(true);
    const published = act.decide({ ws: out.workspace, sop: sopOf(out.workspace), actor: direktur }, "approve");
    expect(published.ok, published.ok ? "" : published.error).toBe(true);
  });

  it("tahap yang pemilihnya masih aktif tidak disentuh", () => {
    const { ws } = inReview();
    const out = rebindPendingDeciders(ws, [dewi, agus, bambang, newAccount("u-x", "kepala-bagian", "keu")], admin);
    expect(out.rebound).toEqual([]);
    expect(out.waiting).toEqual([]);
    expect(out.workspace).toBe(ws);
  });
});
