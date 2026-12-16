import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, FALLBACK_UNIT_CODE, defaultConfig, isValidPattern, normalizeConfig, resolveUnitCode } from "./config";

describe("normalizeConfig()", () => {
  it("data kosong atau bukan objek → pengaturan bawaan", () => {
    expect(normalizeConfig(undefined)).toEqual(DEFAULT_CONFIG);
    expect(normalizeConfig("x")).toEqual(DEFAULT_CONFIG);
  });

  it("pola tanpa {seq} ditolak dan diganti bawaan", () => {
    expect(isValidPattern("SOP/{unit}/{year}")).toBe(false);
    expect(normalizeConfig({ numberPattern: "SOP/{unit}/{year}" }).numberPattern).toBe(DEFAULT_CONFIG.numberPattern);
    expect(normalizeConfig({ numberPattern: "{unit}-{seq}" }).numberPattern).toBe("{unit}-{seq}");
  });

  it("departemen: kode dirapikan (huruf besar), entri rusak dan id ganda dibuang", () => {
    const c = normalizeConfig({
      companyName: "PT Contoh",
      departments: [
        { id: "a", name: " Gudang ", code: " gdg " },
        { id: "a", name: "Ganda", code: "GGG" },
        { id: "b", name: "", code: "XXX" },
        { id: "c", name: "Tanpa kode", code: "  " },
        { id: 5, name: "Salah tipe", code: "ZZZ" },
        null,
      ],
    });
    expect(c.companyName).toBe("PT Contoh");
    expect(c.departments).toEqual([{ id: "a", name: "Gudang", code: "GDG" }]);
  });

  it("daftar departemen yang semuanya rusak → memakai bawaan", () => {
    expect(normalizeConfig({ departments: [{ id: "", name: "", code: "" }] }).departments).toEqual(DEFAULT_CONFIG.departments);
  });

  it("defaultConfig() mengembalikan salinan yang tidak mengubah bawaan", () => {
    const c = defaultConfig();
    c.departments[0].code = "RUSAK";
    expect(DEFAULT_CONFIG.departments[0].code).not.toBe("RUSAK");
  });
});

describe("resolveUnitCode()", () => {
  const c = defaultConfig();
  it("cocok dengan nama atau kode, tanpa peduli huruf besar-kecil", () => {
    expect(resolveUnitCode(c, "keuangan")).toBe("KEU");
    expect(resolveUnitCode(c, "SDM")).toBe("SDM");
    expect(resolveUnitCode(c, " sek ")).toBe("SEK");
  });
  it("memakai petunjuk pertama yang cocok", () => {
    expect(resolveUnitCode(c, "Unit tak dikenal", "Keuangan", "SDM")).toBe("KEU");
    expect(resolveUnitCode(c, "", "Pelayanan Publik")).toBe("PLY");
  });
  it("tidak ada yang cocok → UMUM", () => {
    expect(resolveUnitCode(c, "Kantor Desa, Bagian Pelayanan")).toBe(FALLBACK_UNIT_CODE);
    expect(resolveUnitCode(c)).toBe(FALLBACK_UNIT_CODE);
  });
});
