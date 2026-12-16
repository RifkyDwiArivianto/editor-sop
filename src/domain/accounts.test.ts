import { describe, expect, it } from "vitest";
import {
  SAMPLE_ACCOUNTS,
  accountById,
  accountUnitName,
  approverCandidates,
  departmentById,
  reviewerCandidates,
} from "./accounts";

const [rina, hendra, dewi, agus, bambang] = SAMPLE_ACCOUNTS;

describe("akun contoh", () => {
  it("id dan nama unik, dan tiap departemen yang dirujuk ada", () => {
    expect(new Set(SAMPLE_ACCOUNTS.map((a) => a.id)).size).toBe(SAMPLE_ACCOUNTS.length);
    expect(new Set(SAMPLE_ACCOUNTS.map((a) => a.name)).size).toBe(SAMPLE_ACCOUNTS.length);
    for (const a of SAMPLE_ACCOUNTS) {
      if (a.departmentId) expect(departmentById(a.departmentId)).toBeDefined();
    }
  });

  it("cukup untuk mendemokan alur: tiap departemen punya staf dan kepala bagian, ada satu kepala divisi", () => {
    for (const dept of ["sek", "keu"]) {
      const inDept = SAMPLE_ACCOUNTS.filter((a) => a.departmentId === dept);
      expect(inDept.some((a) => a.role === "staf")).toBe(true);
      expect(inDept.some((a) => a.role === "kepala-bagian")).toBe(true);
    }
    expect(SAMPLE_ACCOUNTS.filter((a) => a.role === "kepala-divisi")).toHaveLength(1);
  });
});

describe("accountById() dan accountUnitName()", () => {
  it("mencari akun menurut id; id kosong atau tak dikenal → undefined", () => {
    expect(accountById(rina.id)).toBe(rina);
    expect(accountById("tidak-ada")).toBeUndefined();
    expect(accountById(null)).toBeUndefined();
  });

  it("nama unit memakai departemen, atau divisi untuk akun lintas departemen", () => {
    expect(accountUnitName(rina)).toBe(departmentById("sek")?.name);
    expect(accountUnitName(bambang)).toBe("Divisi Administrasi");
  });
});

describe("kandidat pemeriksa dan pengesah", () => {
  it("pemeriksa = kepala bagian departemen yang sama dengan penyusun", () => {
    expect(reviewerCandidates(rina)).toEqual([hendra]);
    expect(reviewerCandidates(dewi)).toEqual([agus]);
  });

  it("kepala bagian dan akun lintas departemen tidak punya kandidat pemeriksa", () => {
    expect(reviewerCandidates(hendra)).toEqual([]);
    expect(reviewerCandidates(bambang)).toEqual([]);
    expect(reviewerCandidates(undefined)).toEqual([]);
  });

  it("pengesah = kepala divisi, bukan penyusunnya sendiri", () => {
    expect(approverCandidates(rina)).toEqual([bambang]);
    expect(approverCandidates(bambang)).toEqual([]);
  });
});
