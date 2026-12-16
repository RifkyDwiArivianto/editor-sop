import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SAMPLE_ACCOUNTS, setAccountDirectory } from "@/domain/accounts";
import { makeAudit } from "@/domain/audit";
import type { Sop } from "@/domain/sop";
import { TEMPLATES } from "@/templates";
import ApprovalForm from "./ApprovalForm";

const dewi = SAMPLE_ACCOUNTS.find((a) => a.role === "staf" && a.departmentId === "keu") ?? SAMPLE_ACCOUNTS.find((a) => a.role === "staf")!;
const manager = SAMPLE_ACCOUNTS.find((a) => a.role === "kepala-bagian" && a.departmentId === dewi.departmentId)!;

function render(sop: Sop, audit = [] as ReturnType<typeof makeAudit>[]) {
  setAccountDirectory(SAMPLE_ACCOUNTS);
  return renderToString(h(ApprovalForm, { sop, account: dewi, canSubmit: true, onSubmit: () => undefined, onDecision: () => undefined, onWithdraw: () => undefined, onCreateVersion: () => undefined, audit }));
}

describe("ApprovalForm: riwayat per orang", () => {
  const base = TEMPLATES[0].sop;
  const sop: Sop = {
    ...base,
    status: "draft",
    approval: {
      ...base.approval,
      owner: { accountId: dewi.id, name: dewi.name, title: dewi.title },
      reviewer: { accountId: manager.id, name: manager.name, title: manager.title },
      rejection: { accountId: manager.id, name: manager.name, title: manager.title, at: "2026-12-16T04:00:00.000Z", reason: "gk suka", stage: "review" },
    },
  };
  const rejected = makeAudit("rejected", { id: manager.id, name: manager.name }, { docId: sop.id, number: "X" }, "SOP ditolak: gk suka", "2026-12-16T04:00:00.000Z", "gk suka");

  it("tombol Riwayat muncul di kartu orang yang punya keputusan, tidak di kartu lain", () => {
    const html = render(sop, [rejected]);
    expect(html).toContain("Riwayat (1)");
    expect(html.match(/Riwayat \(\d+\)/g)).toHaveLength(1);
  });

  it("tanpa riwayat tidak ada tombol; bar merah penolakan tidak ditampilkan", () => {
    const html = render(sop);
    expect(html).not.toContain("Riwayat (");
    expect(html).not.toContain("Ditolak oleh");
  });

  it("entri milik dokumen lain tidak ikut", () => {
    expect(render(sop, [{ ...rejected, docId: "lain" }])).not.toContain("Riwayat (");
  });
});
