import { describe, expect, it } from "vitest";
import { paginate, paginateWithLegend } from "./paginate";
import { wrapLines } from "./text";

describe("paginate()", () => {
  it("semua baris muat: satu halaman, tanda tangan di halaman yang sama", () => {
    const p = paginate([60, 60, 60], 600, 44, 120);
    expect(p.pages).toEqual([{ start: 0, end: 3 }]);
    expect(p.signatureOnOwnPage).toBe(false);
  });

  it("memecah di batas baris, header dihitung tiap halaman", () => {
    const p = paginate([100, 100, 100, 100], 44 + 250, 44, 0);
    expect(p.pages).toEqual([{ start: 0, end: 2 }, { start: 2, end: 4 }]);
  });

  it("baris lebih tinggi dari halaman tetap ditempatkan sendiri (tidak loop tak hingga)", () => {
    const p = paginate([900, 60], 500, 44, 0);
    expect(p.pages).toEqual([{ start: 0, end: 1 }, { start: 1, end: 2 }]);
  });

  it("tanda tangan pindah ke halaman sendiri bila tidak muat", () => {
    expect(paginate([100, 100], 44 + 230, 44, 120).signatureOnOwnPage).toBe(true);
  });

  it("tanpa baris tetap menghasilkan satu halaman", () => {
    expect(paginate([], 500, 44, 100).pages).toEqual([{ start: 0, end: 0 }]);
  });
});

describe("paginateWithLegend()", () => {
  it("legenda muat di halaman terakhir: baris terakhir tidak dipindah sendirian", () => {
    // 44 + 3*100 = 344; sisa 36 untuk legenda 30
    expect(paginateWithLegend([100, 100, 100], 380, 44, 30).pages).toEqual([{ start: 0, end: 3 }]);
  });
  it("legenda tidak muat bersama baris terakhir: baris itu pindah ke halaman berikutnya", () => {
    expect(paginateWithLegend([100, 100, 100], 360, 44, 30).pages).toEqual([{ start: 0, end: 2 }, { start: 2, end: 3 }]);
  });
  it("tanpa baris tetap satu halaman", () => {
    expect(paginateWithLegend([], 500, 44, 30).pages).toEqual([{ start: 0, end: 0 }]);
  });
});

describe("wrapLines()", () => {
  it("memecah per kata dan memotong dengan elipsis", () => {
    expect(wrapLines("satu dua tiga empat", 9, 3)).toEqual(["satu dua", "tiga", "empat"]);
    const cut = wrapLines("aaa bbb ccc ddd eee", 3, 2);
    expect(cut).toHaveLength(2);
    expect(cut[1].endsWith("…")).toBe(true);
  });
  it("memecah kata yang lebih panjang dari baris", () => {
    expect(wrapLines("abcdefgh", 3, 5)).toEqual(["abc", "def", "gh"]);
  });
});
