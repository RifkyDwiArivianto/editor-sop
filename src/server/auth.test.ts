import { beforeAll, describe, expect, it } from "vitest";
import { createSession, parseSession, sessionValid } from "./auth";

beforeAll(() => { process.env.SESSION_SECRET = "x".repeat(40); });

describe("sesi", () => {
  const now = 1_800_000_000_000;
  const key = { passwordHash: "hash-lama", sessionVersion: 0 };
  it("sah dengan kunci yang sama; tidak sah setelah kata sandi diganti, setelah Keluar, atau setelah kedaluwarsa", () => {
    const { token, maxAge } = createSession("u1", key, now);
    const parsed = parseSession(token)!;
    expect(parsed.userId).toBe("u1");
    expect(sessionValid(parsed, key, now)).toBe(true);
    expect(sessionValid(parsed, { ...key, passwordHash: "hash-baru" }, now)).toBe(false);
    expect(sessionValid(parsed, { ...key, sessionVersion: 1 }, now)).toBe(false);
    expect(sessionValid(parsed, key, now + (maxAge + 1) * 1000)).toBe(false);
  });
  it("sesi baru setelah Keluar sah, yang lama tetap tidak", () => {
    const old = parseSession(createSession("u1", key, now).token)!;
    const next = { ...key, sessionVersion: 1 };
    const fresh = parseSession(createSession("u1", next, now).token)!;
    expect(sessionValid(fresh, next, now)).toBe(true);
    expect(sessionValid(old, next, now)).toBe(false);
  });
  it("token yang dipalsukan atau rusak ditolak", () => {
    const { token } = createSession("u1", key, now);
    const [encoded, sig] = token.split(".");
    const forged = `${Buffer.from("u2." + Math.floor(now / 1000 + 999)).toString("base64url")}.${sig}`;
    expect(sessionValid(parseSession(forged)!, key, now)).toBe(false);
    expect(parseSession("sampah")).toBeNull();
    expect(parseSession(`${encoded}.${sig}.x`)).toBeNull();
  });
});
