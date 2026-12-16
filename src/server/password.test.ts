import { scryptSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyPassword } from "./accounts";

const salt = "a".repeat(32);
const stored = `scrypt$${salt}$${scryptSync("kata-sandi-panjang", salt, 64).toString("hex")}`;

describe("verifyPassword()", () => {
  it("benar hanya untuk kata sandi yang cocok", async () => {
    expect(await verifyPassword("kata-sandi-panjang", stored)).toBe(true);
    expect(await verifyPassword("salah", stored)).toBe(false);
  });
  it("email tidak terdaftar (stored null) selalu ditolak, juga untuk kata sandi kosong atau nol", async () => {
    expect(await verifyPassword("apa-saja", null)).toBe(false);
    expect(await verifyPassword("", null)).toBe(false);
  });
  it("format hash rusak ditolak", async () => {
    expect(await verifyPassword("x", "plain$abc$def")).toBe(false);
  });
});
