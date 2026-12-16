import { describe, expect, it } from "vitest";
import { bumpVersion, compareVersions, isValidVersion, nextVersionOptions } from "./version";

describe("nomor versi", () => {
  it("dibandingkan sebagai bilangan bulat: 1.10 lebih baru dari 1.9", () => {
    expect(compareVersions("1.10", "1.9")).toBeGreaterThan(0);
    expect(compareVersions("2.0", "1.99")).toBeGreaterThan(0);
    expect(compareVersions("1.0", "1.0")).toBe(0);
  });
  it("menaikkan minor dan mayor tanpa kesalahan desimal", () => {
    expect(bumpVersion("1.9", "minor")).toBe("1.10");
    expect(bumpVersion("1.10", "minor")).toBe("1.11");
    expect(bumpVersion("1.10", "major")).toBe("2.0");
  });
  it("bentuk yang tidak valid ditolak", () => {
    expect(["1.0", "12.34"].every(isValidVersion)).toBe(true);
    expect(["1", "1.", "a.b", "1.0.1", ""].some(isValidVersion)).toBe(false);
  });
  it("belum ada versi → pilihan 1.0 atau 2.0", () => {
    expect(nextVersionOptions(undefined)).toEqual({ minor: "1.0", major: "2.0" });
    expect(nextVersionOptions("1.9")).toEqual({ minor: "1.10", major: "2.0" });
  });
});
