import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accountById, type Account } from "@/domain/accounts";
import { dataAccess, SessionExpiredError } from "./dataAccess";
import { emptyWorkspace } from "./workspace";

const rina = accountById("u-rina") as Account;
const reply = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status }));

let calls: string[];
function stubFetch(handler: (url: string) => Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn((url: string) => { calls.push(url); return handler(url); }));
}

beforeEach(async () => {
  calls = [];
  stubFetch(() => reply(200, { workspace: emptyWorkspace(), revision: 1 }));
  await dataAccess.loadWorkspace(rina);
  calls = [];
});
afterEach(() => vi.unstubAllGlobals());

describe("pullRemote()", () => {
  it("hasil yang tidak dipakai (canApply false) tidak memajukan revisi: penarikan berikutnya tetap dari revisi lama", async () => {
    stubFetch(() => reply(200, { workspace: emptyWorkspace(), revision: 2 }));
    expect(await dataAccess.pullRemote(emptyWorkspace(), () => false)).toBeNull();
    expect(await dataAccess.pullRemote(emptyWorkspace(), () => false)).toBeNull();
    expect(calls).toEqual(["/api/workspace?since=1", "/api/workspace?since=1"]);
  });

  it("hasil yang dipakai memajukan revisi", async () => {
    stubFetch(() => reply(200, { workspace: emptyWorkspace(), revision: 2 }));
    expect(await dataAccess.pullRemote(emptyWorkspace(), () => true)).not.toBeNull();
    stubFetch(() => reply(200, { unchanged: true, revision: 2 }));
    expect(await dataAccess.pullRemote(emptyWorkspace(), () => true)).toBeNull();
    expect(calls.at(-1)).toBe("/api/workspace?since=2");
  });

  it("sesi habis (401) dilempar sebagai SessionExpiredError", async () => {
    stubFetch(() => reply(401, { error: "Sesi berakhir. Silakan masuk lagi." }));
    await expect(dataAccess.pullRemote(emptyWorkspace(), () => true)).rejects.toBeInstanceOf(SessionExpiredError);
  });
});
