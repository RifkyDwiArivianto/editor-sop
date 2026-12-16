import { describe, expect, it } from "vitest";
import { allocateNumber, counterKey, formatNumber } from "./numbering";

const P = "SOP/{unit}/{seq}/{year}";

describe("formatNumber()", () => {
  it("mengisi token dan membulatkan urutan jadi 3 digit", () => {
    expect(formatNumber(P, "KEU", 3, 2026)).toBe("SOP/KEU/003/2026");
    expect(formatNumber(P, "KEU", 1234, 2026)).toBe("SOP/KEU/1234/2026");
    expect(formatNumber("{unit}-{seq}", "SDM", 12, 2026)).toBe("SDM-012");
  });
});

describe("allocateNumber()", () => {
  const base = { pattern: P, unitCode: "KEU", year: 2026, counters: {}, taken: [] as string[] };

  it("mulai dari 001 dan naik per unit dan tahun", () => {
    const a = allocateNumber(base);
    expect(a.number).toBe("SOP/KEU/001/2026");
    const b = allocateNumber({ ...base, counters: a.counters });
    expect(b.number).toBe("SOP/KEU/002/2026");
    const sdm = allocateNumber({ ...base, unitCode: "SDM", counters: b.counters });
    expect(sdm.number).toBe("SOP/SDM/001/2026");
    const next = allocateNumber({ ...base, year: 2027, counters: b.counters });
    expect(next.number).toBe("SOP/KEU/001/2027");
  });

  it("tidak mengubah penghitung asal dan mencatat urutan terakhir", () => {
    const counters = { [counterKey("KEU", 2026)]: 4 };
    const a = allocateNumber({ ...base, counters });
    expect(counters[counterKey("KEU", 2026)]).toBe(4);
    expect(a.number).toBe("SOP/KEU/005/2026");
    expect(a.counters[counterKey("KEU", 2026)]).toBe(5);
  });

  it("melewati nomor yang sudah terpakai (mis. diketik manual), tanpa peduli huruf besar-kecil dan spasi", () => {
    const a = allocateNumber({ ...base, taken: ["SOP/KEU/001/2026", " sop/keu/002/2026 "] });
    expect(a.number).toBe("SOP/KEU/003/2026");
    expect(a.counters[counterKey("KEU", 2026)]).toBe(3);
  });

  it("nomor unit lain tidak mengganggu", () => {
    const a = allocateNumber({ ...base, taken: ["SOP/SDM/001/2026"] });
    expect(a.number).toBe("SOP/KEU/001/2026");
  });
});
