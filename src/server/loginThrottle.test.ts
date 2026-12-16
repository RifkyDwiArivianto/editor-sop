import { beforeEach, describe, expect, it } from "vitest";
import { lockedSeconds, MAX_FAILURES, recordFailure, recordSuccess, resetThrottle, WINDOW_MS } from "./loginThrottle";

beforeEach(resetThrottle);

describe("loginThrottle", () => {
  it("terkunci setelah batas gagal, tidak sebelumnya", () => {
    for (let i = 0; i < MAX_FAILURES - 1; i++) recordFailure("a@x.id", 1000);
    expect(lockedSeconds("a@x.id", 1000)).toBe(0);
    recordFailure("a@x.id", 1000);
    expect(lockedSeconds("a@x.id", 1000)).toBeGreaterThan(0);
  });
  it("email tidak peka huruf besar dan akun lain tidak ikut terkunci", () => {
    for (let i = 0; i < MAX_FAILURES; i++) recordFailure("A@x.id", 1000);
    expect(lockedSeconds("a@X.id", 1000)).toBeGreaterThan(0);
    expect(lockedSeconds("b@x.id", 1000)).toBe(0);
  });
  it("terbuka lagi setelah jendela habis, dan berhasil masuk menghapus hitungan", () => {
    for (let i = 0; i < MAX_FAILURES; i++) recordFailure("a@x.id", 1000);
    expect(lockedSeconds("a@x.id", 1000 + WINDOW_MS)).toBe(0);
    recordFailure("b@x.id", 1000);
    recordSuccess("b@x.id");
    for (let i = 0; i < MAX_FAILURES - 1; i++) recordFailure("b@x.id", 2000);
    expect(lockedSeconds("b@x.id", 2000)).toBe(0);
  });
});
