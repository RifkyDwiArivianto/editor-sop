import { describe, expect, it } from "vitest";
import mysql from "mysql2/promise";
import { createEmptySop } from "@/domain/sop";
import type { Account } from "@/domain/accounts";
import { addNewDoc, emptyWorkspace, type DocRecord, type WorkspaceState } from "@/store/workspace";

const BASE = process.env.ITEST_BASE_URL ?? "http://localhost:3100";
const DEMO_PASSWORD = "DemoSop2026!#1234";
const ADMIN = { email: "admin@uji.id", password: "AdminUji-2026-xyz!!" };
const email = (who: string) => `${who}@nusantaramitra.example`;
/** tanda tangan PNG 1x1 yang lolos validasi */
const SIGNATURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

interface Res<T = Record<string, unknown>> { status: number; json: T; headers: Headers }
async function call<T = Record<string, unknown>>(method: string, path: string, opts: { cookie?: string; body?: unknown } = {}): Promise<Res<T>> {
  const response = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(opts.cookie ? { Cookie: opts.cookie } : {}) },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const json = (await response.json().catch(() => ({}))) as T;
  return { status: response.status, json, headers: response.headers };
}

async function login(who: string, password = DEMO_PASSWORD): Promise<{ cookie: string; account: Account & { email: string } }> {
  const address = who.includes("@") ? who : email(who);
  const res = await call<{ account: Account & { email: string } }>("POST", "/api/auth/login", { body: { email: address, password } });
  expect(res.status, `login ${address}`).toBe(200);
  const cookie = (res.headers.getSetCookie()[0] ?? "").split(";")[0];
  expect(cookie).toContain("sop_session=");
  return { cookie, account: res.json.account };
}

interface Stored { workspace: WorkspaceState; revision: number }
const getWs = (cookie: string) => call<Stored>("GET", "/api/workspace", { cookie });
const activeSop = (doc: DocRecord) => doc.drafts.find((d) => d.id === doc.activeDraftId)!.sop;

describe("login dan sesi", () => {
  it("membatasi percobaan: 5 gagal berturut-turut, lalu 429 dengan Retry-After; akun lain tidak ikut terkunci", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await call("POST", "/api/auth/login", { body: { email: "hantu@uji.id", password: "salah-salah-salah" } })).status).toBe(401);
    }
    const blocked = await call("POST", "/api/auth/login", { body: { email: "hantu@uji.id", password: "salah-salah-salah" } });
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    await login("rina"); // tidak terpengaruh
  });

  it("Keluar mencabut semua sesi akun itu, di perangkat mana pun; masuk lagi berfungsi", async () => {
    const a = await login("nadia");
    const b = await login("nadia");
    expect((await getWs(a.cookie)).status).toBe(200);
    expect((await call("POST", "/api/auth/logout", { cookie: b.cookie })).status).toBe(200);
    expect((await getWs(a.cookie)).status).toBe(401);
    expect((await getWs(b.cookie)).status).toBe(401);
    expect((await getWs((await login("nadia")).cookie)).status).toBe(200);
  });
});

describe("kelola akun oleh admin", () => {
  it("jabatan hanya admin yang boleh mengubah; nama boleh diubah sendiri", async () => {
    const rina = await login("rina");
    expect((await call("PATCH", "/api/accounts/me", { cookie: rina.cookie, body: { name: rina.account.name, title: "Direktur" } })).status).toBe(403);
    expect((await call("PATCH", "/api/accounts/me", { cookie: rina.cookie, body: { name: "Rina Maharani" } })).status).toBe(200);
    expect((await call("PATCH", "/api/accounts/u_demo_rina", { cookie: rina.cookie, body: { title: "Direktur" } })).status).toBe(403);
    const admin = await login(ADMIN.email, ADMIN.password);
    const res = await call<{ account: { title: string } }>("PATCH", "/api/accounts/u_demo_rina", { cookie: admin.cookie, body: { title: "Staf Senior Sekretariat" } });
    expect(res.status).toBe(200);
    expect(res.json.account.title).toBe("Staf Senior Sekretariat");
  });

  it("reset kata sandi membatalkan sesi lama; kata sandi lama tidak berlaku, yang baru berlaku", async () => {
    const dewi = await login("dewi");
    const admin = await login(ADMIN.email, ADMIN.password);
    expect((await call("PATCH", "/api/accounts/u_demo_dewi", { cookie: admin.cookie, body: { password: "pendek" } })).status).toBe(400);
    expect((await call("PATCH", "/api/accounts/u_demo_dewi", { cookie: admin.cookie, body: { password: "kata-sandi-baru-123" } })).status).toBe(200);
    expect((await getWs(dewi.cookie)).status).toBe(401);
    expect((await call("POST", "/api/auth/login", { body: { email: email("dewi"), password: DEMO_PASSWORD } })).status).toBe(401);
    await login("dewi", "kata-sandi-baru-123");
  });

  it("menonaktifkan akun: sesi berjalan langsung ditolak dan tidak bisa masuk; admin tidak bisa dinonaktifkan", async () => {
    const siti = await login("siti");
    const admin = await login(ADMIN.email, ADMIN.password);
    expect((await call("PATCH", "/api/accounts/u_demo_siti", { cookie: admin.cookie, body: { active: false } })).status).toBe(200);
    expect((await getWs(siti.cookie)).status).toBe(401);
    expect((await call("POST", "/api/auth/login", { body: { email: email("siti"), password: DEMO_PASSWORD } })).status).toBe(401);
    const adminId = admin.account.id;
    expect((await call("PATCH", `/api/accounts/${adminId}`, { cookie: admin.cookie, body: { active: false } })).status).toBe(422);
  });
});

describe("persetujuan berjenjang pada database sungguhan", () => {
  it("pemeriksa lalu Direktur menyetujui SOP seed; syarat tanda tangan, admin, dan pengajuan basi ditegakkan", async () => {
    const admin = await login(ADMIN.email, ADMIN.password);
    const adminWs = (await getWs(admin.cookie)).json.workspace;
    const inReview = Object.values(adminWs.docs).find((d) => activeSop(d).status === "review");
    expect(inReview, "seed harus memuat SOP berstatus review").toBeTruthy();
    const sop = activeSop(inReview!);
    const reviewerId = sop.approval.reviewer?.accountId ?? "";
    expect(reviewerId, "SOP review harus punya pemeriksa").toMatch(/^u_demo_/);
    const reviewerKey = reviewerId.replace("u_demo_", "");
    const submittedAt = sop.approval.submittedAt ?? null;

    // admin dilarang memutuskan
    expect((await call("POST", "/api/approval", { cookie: admin.cookie, body: { docId: inReview!.id, action: "approve", seenSubmittedAt: submittedAt } })).status).toBe(422);

    const reviewer = await login(reviewerKey);
    const decide = (cookie: string, body: Record<string, unknown>) => call<{ workspace: WorkspaceState; error?: string }>("POST", "/api/approval", { cookie, body: { docId: inReview!.id, ...body } });

    // tanpa tanda tangan: ditolak
    await call("DELETE", "/api/accounts/me/signature", { cookie: reviewer.cookie });
    const noSig = await decide(reviewer.cookie, { action: "approve", seenSubmittedAt: submittedAt });
    expect(noSig.status).toBeGreaterThanOrEqual(400);
    expect(noSig.status).toBeLessThan(500);

    expect((await call("PUT", "/api/accounts/me/signature", { cookie: reviewer.cookie, body: { signature: SIGNATURE } })).status).toBe(200);
    // pengajuan basi: ditolak 409
    expect((await decide(reviewer.cookie, { action: "approve", seenSubmittedAt: "2000-01-01T00:00:00.000Z" })).status).toBe(409);

    const first = await decide(reviewer.cookie, { action: "approve", seenSubmittedAt: submittedAt });
    expect(first.status, JSON.stringify(first.json)).toBe(200);
    expect(activeSop(first.json.workspace.docs[inReview!.id]).status).toBe("approved");

    // Direktur mengesahkan
    const director = await login("bambang");
    expect((await call("PUT", "/api/accounts/me/signature", { cookie: director.cookie, body: { signature: SIGNATURE } })).status).toBe(200);
    const afterFirst = (await getWs(director.cookie)).json.workspace.docs[inReview!.id];
    const second = await decide(director.cookie, { action: "approve", seenSubmittedAt: activeSop(afterFirst).approval.submittedAt ?? null });
    expect(second.status, JSON.stringify(second.json)).toBe(200);
    expect(second.json.workspace.docs[inReview!.id].number).toBe(inReview!.number);
    expect(activeSop(second.json.workspace.docs[inReview!.id]).status).toBe("published");
  });
});

describe("pengesah nonaktif: menunggu pengganti berjabatan sama", () => {
  it("SOP tetap menunggu; Manager baru tidak boleh menggantikan Direktur; Direktur baru meneruskan dan bisa mengesahkan", async () => {
    const admin = await login(ADMIN.email, ADMIN.password);
    const ws0 = (await getWs(admin.cookie)).json.workspace;
    const doc = Object.values(ws0.docs).find((d) => activeSop(d).status === "approved");
    expect(doc, "seed harus memuat SOP berstatus approved (menunggu pengesah)").toBeTruthy();
    const oldApprover = activeSop(doc!).approval.approver!;
    const submittedAt = activeSop(doc!).approval.submittedAt ?? null;
    const approverOf = async () => activeSop((await getWs(admin.cookie)).json.workspace.docs[doc!.id]).approval.approver?.accountId;

    // 1) pengesah dinonaktifkan: SOP tetap menunggu, tidak berpindah ke siapa pun
    const off = await call<{ waitingForReplacement: number }>("PATCH", `/api/accounts/${oldApprover.accountId}`, { cookie: admin.cookie, body: { active: false } });
    expect(off.status).toBe(200);
    expect(off.json.waitingForReplacement).toBeGreaterThan(0);
    expect(await approverOf()).toBe(oldApprover.accountId);

    // 2) Manager baru (peran lain) tidak boleh menggantikan Direktur
    const manager = await call<{ deciderReplaced?: number }>("POST", "/api/accounts", {
      cookie: admin.cookie,
      body: { name: "Manager Uji", email: "manager.uji@uji.id", title: "Manager Uji", role: "kepala-bagian", departmentId: "keu", password: "ManagerUji-2026-xyz" },
    });
    expect(manager.status, JSON.stringify(manager.json)).toBe(201);
    expect(manager.json.deciderReplaced ?? 0).toBe(0);
    expect(await approverOf()).toBe(oldApprover.accountId);

    // 3) Direktur baru: tahap pengesahan dialihkan otomatis
    const director = await call<{ account: { id: string }; deciderReplaced?: number }>("POST", "/api/accounts", {
      cookie: admin.cookie,
      body: { name: "Direktur Pengganti", email: "direktur.baru@uji.id", title: "Direktur", role: "kepala-divisi", departmentId: null, password: "DirekturBaru-2026-xyz" },
    });
    expect(director.status, JSON.stringify(director.json)).toBe(201);
    expect(director.json.deciderReplaced).toBeGreaterThan(0);
    expect(await approverOf()).toBe(director.json.account.id);
    const after = (await getWs(admin.cookie)).json.workspace;
    expect(after.audit.some((e) => e.kind === "decider-replaced" && e.docId === doc!.id)).toBe(true);
    expect(after.docs[doc!.id].shares.some((s) => s.accountId === director.json.account.id)).toBe(true);

    // 4) Direktur baru melihat SOP-nya dan mengesahkan
    const fresh = await login("direktur.baru@uji.id", "DirekturBaru-2026-xyz");
    expect((await call("PUT", "/api/accounts/me/signature", { cookie: fresh.cookie, body: { signature: SIGNATURE } })).status).toBe(200);
    expect((await getWs(fresh.cookie)).json.workspace.docs[doc!.id]).toBeTruthy();
    const decision = await call<{ workspace: WorkspaceState }>("POST", "/api/approval", { cookie: fresh.cookie, body: { docId: doc!.id, action: "approve", seenSubmittedAt: submittedAt } });
    expect(decision.status, JSON.stringify(decision.json)).toBe(200);
    expect(activeSop(decision.json.workspace.docs[doc!.id]).status).toBe("published");
  });
});

describe("penomoran dan aturan integritas melalui API", () => {
  const fresh = (account: Account, id: string, year = 2026) => addNewDoc(emptyWorkspace(), createEmptySop(id), account, null, year);
  const submitDoc = async (cookie: string, account: Account, added: ReturnType<typeof fresh>, forceNumber?: string) => {
    const { workspace, revision } = (await getWs(cookie)).json;
    const doc = forceNumber
      ? { ...added.doc, number: forceNumber, drafts: added.doc.drafts.map((d) => ({ ...d, sop: { ...d.sop, meta: { ...d.sop.meta, number: forceNumber } } })) }
      : added.doc;
    void account;
    return call<{ revision?: number; adjusted?: boolean; error?: string }>("PUT", "/api/workspace", {
      cookie,
      body: { workspace: { ...workspace, docs: { ...workspace.docs, [doc.id]: doc }, audit: [...workspace.audit, ...added.workspace.audit] }, baseRevision: revision },
    });
  };

  it("dua penyusun yang mengusulkan nomor sama mendapat nomor berbeda dari server; semua nomor di database unik", async () => {
    const a = await login("rina");
    const b = await login("hendra");
    const first = await submitDoc(a.cookie, a.account, fresh(a.account, "itest-doc-a"));
    expect(first.status, JSON.stringify(first.json)).toBe(200);
    const numberA = (await getWs(a.cookie)).json.workspace.docs["itest-doc-a"].number;
    expect(numberA).not.toBe("");

    const second = await submitDoc(b.cookie, b.account, fresh(b.account, "itest-doc-b"), numberA);
    expect(second.status, JSON.stringify(second.json)).toBe(200);
    expect(second.json.adjusted).toBe(true);
    const wsB = (await getWs(b.cookie)).json.workspace;
    const docB = wsB.docs["itest-doc-b"];
    expect(docB.number).not.toBe(numberA);
    expect(docB.drafts.every((d) => d.sop.meta.number === docB.number)).toBe(true);

    const db = await mysql.createConnection({ host: "127.0.0.1", user: process.env.DB_USER ?? "editor_sop_app", password: process.env.DB_PASSWORD ?? "uji-lokal-123", database: process.env.DB_NAME ?? "editor_sop_local" });
    const [rows] = await db.query("SELECT workspace_json FROM workspace_state WHERE singleton_id = 1");
    await db.end();
    const stored = JSON.parse((rows as { workspace_json: string }[])[0].workspace_json) as WorkspaceState;
    const numbers = Object.values(stored.docs).map((d) => d.number.toLowerCase());
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it("nomor yang sudah diberikan, riwayat, dan penghapusan SOP dijaga server", async () => {
    const rina = await login("rina");
    const { workspace, revision } = (await getWs(rina.cookie)).json;
    const mine = Object.values(workspace.docs).find((d) => d.ownerId === rina.account.id)!;
    const put = (docs: Record<string, DocRecord>) => call<{ error?: string }>("PUT", "/api/workspace", { cookie: rina.cookie, body: { workspace: { ...workspace, docs }, baseRevision: revision } });

    const renumber = await put({ ...workspace.docs, [mine.id]: { ...mine, number: "SOP/PALSU/001/2026" } });
    expect(renumber.status).toBe(403);
    expect(renumber.json.error).toContain("Nomor SOP");

    const { [mine.id]: _removed, ...withoutMine } = workspace.docs;
    void _removed;
    const removal = await put(withoutMine);
    expect(removal.status).toBe(403);
    expect(removal.json.error).toContain("tidak bisa dihapus");

    if (mine.history.length > 0) {
      const erased = await put({ ...workspace.docs, [mine.id]: { ...mine, history: [] } });
      expect(erased.status).toBe(403);
      expect(erased.json.error).toContain("Riwayat");
    }
  });
});

describe("alih kepemilikan SOP yatim", () => {
  type Group = { ownerId: string; ownerName: string; docs: { id: string; blocked: boolean }[] };

  it("hanya admin yang boleh; SOP milik akun nonaktif bisa dialihkan ke akun aktif dan tercatat di audit", async () => {
    const rina = await login("rina");
    expect((await call("GET", "/api/orphans", { cookie: rina.cookie })).status).toBe(403);
    expect((await call("POST", "/api/orphans", { cookie: rina.cookie, body: { fromId: "x", toId: "y" } })).status).toBe(403);

    const admin = await login(ADMIN.email, ADMIN.password);
    const accounts = (await call<{ accounts: { id: string; isAdmin: boolean }[] }>("GET", "/api/accounts", { cookie: admin.cookie })).json.accounts.filter((a) => !a.isAdmin);

    // cari pemilik demo yang punya SOP tidak sedang diproses; nonaktifkan bila belum
    let groups = (await call<{ groups: Group[] }>("GET", "/api/orphans", { cookie: admin.cookie })).json.groups;
    if (!groups.some((g) => g.docs.some((d) => !d.blocked))) {
      const ws = (await getWs(admin.cookie)).json.workspace;
      const doc = Object.values(ws.docs).find((d) => d.ownerId.startsWith("u_demo_") && !d.drafts.some((x) => ["review", "approved"].includes(x.sop.status)) && accounts.some((a) => a.id === d.ownerId));
      expect(doc, "seed harus memuat SOP milik akun demo yang tidak sedang diproses").toBeTruthy();
      expect((await call("PATCH", `/api/accounts/${doc!.ownerId}`, { cookie: admin.cookie, body: { active: false } })).status).toBe(200);
      groups = (await call<{ groups: Group[] }>("GET", "/api/orphans", { cookie: admin.cookie })).json.groups;
    }
    const group = groups.find((g) => g.docs.some((d) => !d.blocked))!;
    expect(group, "harus ada SOP yatim").toBeTruthy();
    const movableIds = group.docs.filter((d) => !d.blocked).map((d) => d.id);

    // dari akun yang masih aktif: ditolak
    expect((await call("POST", "/api/orphans", { cookie: admin.cookie, body: { fromId: accounts[0].id, toId: accounts[1].id } })).status).toBe(422);

    // coba akun aktif sebagai pemilik baru sampai ada yang berhak menyusun SOP
    let toId = "";
    let result: { moved: { id: string }[]; skipped: { id: string }[] } | null = null;
    for (const candidate of accounts.filter((a) => a.id !== group.ownerId)) {
      const res = await call<{ moved: { id: string }[]; skipped: { id: string }[] }>("POST", "/api/orphans", { cookie: admin.cookie, body: { fromId: group.ownerId, toId: candidate.id } });
      if (res.status === 200) { toId = candidate.id; result = res.json; break; }
      expect(res.status).toBe(422);
    }
    expect(result, "harus ada akun yang boleh menjadi pemilik baru").toBeTruthy();
    expect(result!.moved.map((d) => d.id).sort()).toEqual([...movableIds].sort());

    const after = (await getWs(admin.cookie)).json.workspace;
    for (const id of movableIds) expect(after.docs[id].ownerId).toBe(toId);
    expect(after.audit.some((e) => e.kind === "owner-transferred" && movableIds.includes(e.docId) && e.actorId === admin.account.id)).toBe(true);
    const stillOrphan = (await call<{ groups: Group[] }>("GET", "/api/orphans", { cookie: admin.cookie })).json.groups.flatMap((g) => g.docs.map((d) => d.id));
    for (const id of movableIds) expect(stillOrphan).not.toContain(id);
  });
});

describe("menonaktifkan akun yang tergabung di tim SOP orang lain", () => {
  it("izin timnya dicabut (kecuali akun yang sedang ditunggu keputusannya); SOP miliknya sendiri tidak disentuh", async () => {
    const admin = await login(ADMIN.email, ADMIN.password);
    const ws0 = (await getWs(admin.cookie)).json.workspace;
    const accounts = (await call<{ accounts: { id: string; isAdmin: boolean }[] }>("GET", "/api/accounts", { cookie: admin.cookie })).json.accounts.filter((a) => !a.isAdmin);
    const waiting = (d: DocRecord, id: string) => d.drafts.some((x) => ["review", "approved"].includes(x.sop.status) && (x.sop.approval.reviewer?.accountId === id || x.sop.approval.approver?.accountId === id));
    const member = accounts.find((a) => Object.values(ws0.docs).some((d) => d.ownerId !== a.id && d.shares.some((s) => s.accountId === a.id && s.role !== "Pemilik") && !waiting(d, a.id)));
    expect(member, "seed harus memuat akun yang menjadi anggota tim SOP orang lain").toBeTruthy();
    const ownedBefore = Object.values(ws0.docs).filter((d) => d.ownerId === member!.id).map((d) => d.id);

    const res = await call<{ sharesRemovedFrom: number }>("PATCH", `/api/accounts/${member!.id}`, { cookie: admin.cookie, body: { active: false } });
    expect(res.status).toBe(200);
    expect(res.json.sharesRemovedFrom).toBeGreaterThan(0);

    const ws1 = (await getWs(admin.cookie)).json.workspace;
    for (const doc of Object.values(ws1.docs)) {
      if (doc.ownerId === member!.id || waiting(doc, member!.id)) continue;
      expect(doc.shares.some((s) => s.accountId === member!.id), `izin ${member!.id} di ${doc.id}`).toBe(false);
    }
    expect(Object.values(ws1.docs).filter((d) => d.ownerId === member!.id).map((d) => d.id)).toEqual(ownedBefore);
    expect(ws1.audit.some((e) => e.kind === "share-revoked" && e.actorId === admin.account.id)).toBe(true);
  });
});
