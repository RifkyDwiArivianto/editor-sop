import { beforeAll, describe, expect, it } from "vitest";
import { createSession, parseSession, sessionValid } from "./auth";

beforeAll(() => { process.env.SESSION_SECRET = "x".repeat(40); });

describe("sesi", () => {
  const now = 1_800_000_000_000;
  it("sah dengan hash yang sama, tidak sah setelah kata sandi diganti atau setelah kedaluwarsa", () => {
    const { token, maxAge } = createSession("u1", "hash-lama", now);
    const parsed = parseSession(token)!;
    expect(parsed.userId).toBe("u1");
    expect(sessionValid(parsed, "hash-lama", now)).toBe(true);
    expect(sessionValid(parsed, "hash-baru", now)).toBe(false);
    expect(sessionValid(parsed, "hash-lama", now + (maxAge + 1) * 1000)).toBe(false);
  });
  it("token yang dipalsukan atau rusak ditolak", () => {
    const { token } = createSession("u1", "h", now);
    const [encoded, sig] = token.split(".");
    const forged = `${Buffer.from("u2." + Math.floor(now / 1000 + 999)).toString("base64url")}.${sig}`;
    expect(sessionValid(parseSession(forged)!, "h", now)).toBe(false);
    expect(parseSession("sampah")).toBeNull();
    expect(parseSession(`${encoded}.${sig}.x`)).toBeNull();
  });
});
