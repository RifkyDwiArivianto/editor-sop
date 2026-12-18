import { describe, expect, it } from "vitest";
import { COLUMNS, TABLES } from "../../database/schema.mjs";

describe("skema database (satu sumber)", () => {
  const sqlOf = (table: string) => TABLES.find((t) => t.name === table)?.sql ?? "";

  it("setiap kolom tambahan untuk database lama juga ada di CREATE TABLE instalasi baru", () => {
    for (const { table, column } of COLUMNS) {
      expect(sqlOf(table), `${table}.${column}`).toMatch(new RegExp(`\\b${column}\\b`));
    }
  });

  it("users dibuat sebelum user_preferences yang merujuknya", () => {
    const names = TABLES.map((t) => t.name);
    expect(names.indexOf("users")).toBeLessThan(names.indexOf("user_preferences"));
  });

  it("semua tabel memakai CREATE TABLE IF NOT EXISTS (aman dijalankan berulang)", () => {
    for (const t of TABLES) expect(t.sql).toContain("CREATE TABLE IF NOT EXISTS");
  });
});
