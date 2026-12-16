import { describe, expect, it } from "vitest";
import { appendAudit, isAuditEntry, makeAudit } from "./audit";

const ANI = { id: "u-ani", name: "Ani" };
const T = { docId: "d1", number: "SOP/KEU/001/2026" };

describe("log audit", () => {
  it("makeAudit mengisi id unik, waktu ISO, dan isian lain apa adanya", () => {
    const a = makeAudit("created", ANI, T, "SOP dibuat", "2026-12-10T08:00:00.000Z");
    const b = makeAudit("created", ANI, T, "SOP dibuat");
    expect(a).toMatchObject({ kind: "created", actor: "Ani", actorId: "u-ani", docId: "d1", number: "SOP/KEU/001/2026", detail: "SOP dibuat", at: "2026-12-10T08:00:00.000Z" });
    expect(a.id).not.toBe(b.id);
    expect(Number.isNaN(Date.parse(b.at))).toBe(false);
  });

  it("appendAudit menambah di akhir tanpa mengubah larik asal", () => {
    const e1 = makeAudit("created", ANI, T, "dibuat");
    const e2 = makeAudit("submitted", ANI, T, "diajukan");
    const log = Object.freeze([e1]);
    const next = appendAudit(log, e2);
    expect(next).toEqual([e1, e2]);
    expect(log).toEqual([e1]);
    expect(next).not.toBe(log);
  });

  it("isAuditEntry menolak data rusak atau jenis yang tidak dikenal", () => {
    expect(isAuditEntry(makeAudit("approved", ANI, T, "ok"))).toBe(true);
    expect(isAuditEntry({ ...makeAudit("created", ANI, T, ""), kind: "dihapus-diam-diam" })).toBe(false);
    expect(isAuditEntry(null)).toBe(false);
    expect(isAuditEntry({ id: 1 })).toBe(false);
  });
});

import { describeChanges, tidyAuditDetail } from "./audit";
import { createEmptySop } from "./sop";

describe("ringkasan log", () => {
  it("log lama berisi JSON utuh diringkas, nama bidang diterjemahkan, teks biasa tidak berubah", () => {
    const old = 'steps: [{"id":"s1","type":"start"},{"id":"s2"}] → [{"id":"s1"},{"id":"s2"},{"id":"s3"}]';
    expect(tidyAuditDetail(old)).toBe("langkah: 2 entri → 3 entri");
    expect(tidyAuditDetail('distribution: [] → [{"unit":"x","form":"elektronik"}]')).toBe("distribusi: 0 entri → 1 entri");
    expect(tidyAuditDetail('meta.title: "A" → "B"')).toBe('judul: "A" → "B"');
    expect(tidyAuditDetail("SOP diajukan untuk ditinjau")).toBe("SOP diajukan untuk ditinjau");
  });

  it("perubahan baru dicatat ringkas dan berbahasa Indonesia", () => {
    const a = createEmptySop("x");
    const b = { ...a, meta: { ...a.meta, purpose: "Baru" }, steps: [...a.steps, { ...a.steps[0], id: "z" }] };
    const lines = describeChanges(a, b);
    expect(lines.some((l) => l.startsWith("tujuan: "))).toBe(true);
    expect(lines.some((l) => l.startsWith("langkah: "))).toBe(true);
    expect(lines.every((l) => l.length < 120 && !l.includes("{"))).toBe(true);
  });
});
