import { accountById, approverCandidates, departmentById, needsReviewer, reviewerCandidates, type Account } from "@/domain/accounts";
import { sanitizeImportedSop } from "@/domain/importSop";
import { uid, type Sop } from "@/domain/sop";
import { validate } from "@/domain/validate";
import { bumpVersion, compareVersions, isValidVersion } from "@/domain/version";
import { isReadOnly, myRoleOf, pendingDecisionBy } from "./access";
import {
  initialsOf,
  logDoc,
  nowTime,
  type DocRecord,
  type ShareRole,
  type WorkspaceState,
} from "./workspace";

/**
 * Semua perubahan dokumen yang punya akibat hak akses atau jejak audit. Fungsi murni: menerima keadaan
 * dan pelaku, memeriksa haknya sendiri, lalu mengembalikan keadaan baru (atau alasan penolakan). Pemeriksaan
 * di sini yang kelak dipindah ke server; tombol yang disembunyikan di layar hanya kemudahan, bukan penjagaan.
 */
export type Result =
  | { ok: true; workspace: WorkspaceState; sop?: Sop; notice: string }
  | { ok: false; error: string };

export interface Ctx {
  ws: WorkspaceState;
  /** SOP yang sedang terbuka di editor (keadaan terbaru, belum tentu sudah tersimpan di draf) */
  sop: Sop;
  actor: Account;
  now?: string;
  /** tanda tangan akun pelaku; diisi server dari database, bukan dari klien */
  signature?: string | null;
}

const fail = (error: string): Result => ({ ok: false, error });
const iso = (c: { now?: string }) => c.now ?? new Date().toISOString();
const historyOf = (actor: Account, text: string) => ({ id: uid("hx"), date: "Hari ini", initials: initialsOf(actor.name), text, time: nowTime() });

function docOf(ctx: Ctx): DocRecord | null {
  return ctx.ws.docs[ctx.sop.id] ?? null;
}

function putDoc(ws: WorkspaceState, doc: DocRecord): WorkspaceState {
  return { ...ws, docs: { ...ws.docs, [doc.id]: doc } };
}

/** Menyimpan keadaan SOP terbuka ke draf aktif. */
function saveActive(doc: DocRecord, sop: Sop, now: string): DocRecord {
  return { ...doc, updatedAt: now, drafts: doc.drafts.map((d) => (d.id === doc.activeDraftId ? { ...d, updatedAt: now, sop } : d)) };
}

const cannotEdit = "Dokumen ini terkunci atau hanya-baca.";

/** Bisa mengubah isi dokumen sekarang? (Draf, bukan hanya-lihat, bukan HP.) */
function editable(ctx: Ctx): DocRecord | null {
  const doc = docOf(ctx);
  return doc && !isReadOnly({ account: ctx.actor, doc, sop: ctx.sop }) ? doc : null;
}

/* ---------- alur persetujuan ---------- */

export function submitForReview(ctx: Ctx): Result {
  const doc = editable(ctx);
  if (!doc) return fail(cannotEdit);
  if (ctx.sop.approval.owner?.accountId !== ctx.actor.id) return fail("Hanya penyusun dokumen yang dapat mengajukan SOP.");
  const errors = validate(ctx.sop).filter((i) => i.severity === "error");
  if (errors.length > 0) {
    return fail(`Belum bisa diajukan: ${errors[0].message}${errors.length > 1 ? ` (dan ${errors.length - 1} masalah lain)` : ""}`);
  }
  const ownerAcc = accountById(ctx.sop.approval.owner?.accountId);
  const reviewerAcc = accountById(ctx.sop.approval.reviewer?.accountId);
  const approverAcc = accountById(ctx.sop.approval.approver?.accountId);
  const reviewed = needsReviewer(ownerAcc?.id);
  if (reviewed && (!reviewerAcc || !reviewerCandidates(ownerAcc).some((a) => a.id === reviewerAcc.id))) {
    const dept = departmentById(ownerAcc?.departmentId)?.name;
    return fail(`Pemeriksa harus Manager ${dept ?? "departemen yang sama"}. Pilih ulang di Pengesahan.`);
  }
  if (!approverAcc || !approverCandidates(ownerAcc).some((a) => a.id === approverAcc.id)) {
    return fail("Pengesah harus Direktur. Pilih ulang di Pengesahan.");
  }
  const now = iso(ctx);
  const sop: Sop = {
    ...ctx.sop,
    status: reviewed ? "review" : "approved",
    approval: { ...ctx.sop.approval, reviewer: reviewed ? ctx.sop.approval.reviewer : undefined, submittedAt: now, ownerSignature: ctx.signature || undefined, rejection: undefined },
  };
  /* pemeriksa dan pengesah otomatis dapat melihat; tanpa ini SOP tidak akan pernah sampai ke mereka */
  const grants = [
    { p: sop.approval.reviewer, role: "pemeriksa" },
    { p: sop.approval.approver, role: "pengesah" },
  ].filter((g) => g.p?.accountId && myRoleOf(doc, g.p.accountId) === null);
  const shares = [
    ...doc.shares,
    ...grants.map((g) => ({ id: uid("sh"), initials: initialsOf(g.p!.name), name: g.p!.name, role: "Dapat melihat" as const, accountId: g.p!.accountId })),
  ];
  let next = putDoc(ctx.ws, saveActive({ ...doc, shares, shared: shares.some((s) => s.role !== "Pemilik") }, sop, now));
  next = logDoc(next, doc.id, ctx.actor, "submitted", reviewed ? "SOP diajukan untuk ditinjau" : "SOP diajukan untuk disahkan", now);
  for (const g of grants) next = logDoc(next, doc.id, ctx.actor, "shared", `SOP otomatis dibagikan kepada ${g.p!.name} (${g.role}, izin lihat)`, now);
  const names = [sop.approval.reviewer?.name, sop.approval.approver?.name].filter(Boolean).join(" dan ");
  return { ok: true, workspace: next, sop, notice: `SOP diajukan dan kini terkunci. ${names} dapat membukanya untuk ${reviewed ? "ditinjau" : "disahkan"}.` };
}

/** Pemilik menarik kembali pengajuan yang belum diputuskan sepenuhnya: kembali ke Draf, cap tinjauan dihapus. */
export function withdraw(ctx: Ctx): Result {
  const { sop, actor } = ctx;
  const doc = docOf(ctx);
  if (!doc || (sop.status !== "review" && sop.status !== "approved")) return fail("SOP tidak sedang dalam proses persetujuan.");
  if (sop.approval.owner?.accountId !== actor.id) return fail("Hanya penyusun dokumen yang dapat menarik kembali pengajuan.");
  const now = iso(ctx);
  const next: Sop = {
    ...sop,
    status: "draft",
    approval: { ...sop.approval, submittedAt: undefined, ownerSignature: undefined, reviewedStamp: undefined, approvedStamp: undefined },
  };
  const ws = logDoc(putDoc(ctx.ws, saveActive(doc, next, now)), doc.id, actor, "withdrawn", "Pengajuan ditarik kembali oleh penyusun", now);
  return { ok: true, workspace: ws, sop: next, notice: "Pengajuan ditarik. SOP kembali ke Draf dan bisa disunting lagi." };
}

export function decide(ctx: Ctx, decision: "approve" | "reject", reason = ""): Result {
  const { sop, actor } = ctx;
  const doc = docOf(ctx);
  if (!doc) return fail("Dokumen tidak ditemukan.");
  if (sop.status !== "review" && sop.status !== "approved") return fail("SOP tidak sedang menunggu keputusan.");
  const isReview = sop.status === "review";
  const expectedId = isReview ? sop.approval.reviewer?.accountId : sop.approval.approver?.accountId;
  if (actor.id !== expectedId || actor.id === sop.approval.owner?.accountId) {
    return fail("Akun ini tidak ditugaskan untuk memberi keputusan pada tahap tersebut.");
  }
  if (decision === "reject" && !reason.trim()) return fail("Alasan penolakan wajib diisi.");
  const now = iso(ctx);
  const stamp = { accountId: actor.id, recordId: uid("appr"), name: actor.name, title: actor.title, at: now };
  const note = reason.trim();
  const signedStamp = { ...stamp, ...(ctx.signature ? { signature: ctx.signature } : {}), ...(note ? { note } : {}) };

  if (decision === "reject") {
    const next: Sop = {
      ...sop,
      status: "draft",
      approval: {
        ...sop.approval,
        submittedAt: undefined,
        ownerSignature: undefined,
        reviewedStamp: undefined,
        approvedStamp: undefined,
        rejection: { ...stamp, reason: reason.trim(), stage: isReview ? "review" : "approval" },
      },
    };
    const ws = logDoc(putDoc(ctx.ws, saveActive(doc, next, now)), doc.id, actor, "rejected", `SOP ditolak: ${reason.trim()}`, now, reason.trim());
    return { ok: true, workspace: ws, sop: next, notice: "SOP dikembalikan ke Draf. Alasan penolakan tersimpan di jejak audit." };
  }

  if (isReview) {
    const next: Sop = { ...sop, status: "approved", approval: { ...sop.approval, reviewedStamp: signedStamp } };
    const ws = logDoc(putDoc(ctx.ws, saveActive(doc, next, now)), doc.id, actor, "approved", note ? `Pemeriksa menyetujui SOP. Catatan: ${note}` : "Pemeriksa menyetujui SOP", now, note || undefined);
    return { ok: true, workspace: ws, sop: next, notice: "Tinjauan disetujui dan diteruskan ke pengesah." };
  }

  const version = sop.meta.version || "1.0";
  const revision = {
    version,
    date: now.slice(0, 10),
    description: sop.approval.changeDescription?.trim() || "Penerbitan pertama",
    sections: sop.approval.changedSections?.trim() ?? "",
    createdBy: sop.approval.owner?.name || doc.ownerName,
    approvedBy: actor.name,
  };
  const published: Sop = {
    ...sop,
    status: "published",
    revisions: [...sop.revisions.filter((r) => r.version !== version), revision],
    approval: { ...sop.approval, approvedStamp: signedStamp },
  };
  /* nomor yang sama (mis. 1.0 yang sudah ditetapkan lewat "Tetapkan versi") digantikan oleh versi terbit, bukan dobel */
  const replaced = doc.versions.filter((v) => v.sop.status !== "obsolete" && v.version !== version);
  const nextDoc: DocRecord = {
    ...saveActive(doc, published, now),
    versions: [
      { id: uid("ver"), version, label: "Terbit", note: revision.description, createdAt: now, sop: published },
      ...doc.versions.filter((v) => v.version !== version).map((v) => ({ ...v, sop: { ...v.sop, status: "obsolete" as const } })),
    ],
    history: [historyOf(actor, `${actor.name} menerbitkan v${version}`), ...doc.history],
  };
  let ws = logDoc(putDoc(ctx.ws, nextDoc), doc.id, actor, "published", note ? `SOP v${version} diterbitkan. Catatan: ${note}` : `SOP v${version} diterbitkan`, now, note || undefined);
  for (const v of replaced) ws = logDoc(ws, doc.id, actor, "obsolete", `Versi ${v.version} ditandai Tidak berlaku`, now);
  return { ok: true, workspace: ws, sop: published, notice: "SOP diterbitkan dan versi sebelumnya ditandai Tidak berlaku." };
}

/** Versi tertinggi yang pernah ada di dokumen (terbit atau sedang disusun). */
function latestVersion(doc: DocRecord, sop: Sop): string {
  return [sop.meta.version, ...doc.versions.map((v) => v.version)].filter(isValidVersion).sort(compareVersions).pop() ?? "1.0";
}

export function createVersion(ctx: Ctx, version: string, description: string, sections = ""): Result {
  const { sop, actor } = ctx;
  const doc = docOf(ctx);
  if (!doc || sop.status !== "published") return fail("Versi baru hanya bisa dibuat dari SOP yang sudah terbit.");
  /* pemilik dokumen juga boleh: setelah SOP dialihkan admin, stempel penyusun di versi terbit tetap nama lama (riwayat) */
  if (sop.approval.owner?.accountId !== actor.id && doc.ownerId !== actor.id) return fail("Hanya pemilik dokumen yang dapat membuat versi baru.");
  if (!description.trim()) return fail("Uraian perubahan wajib diisi.");
  if (!isValidVersion(version) || compareVersions(version, latestVersion(doc, sop)) <= 0) {
    return fail(`Nomor versi harus berbentuk 1.1 dan lebih tinggi dari versi terakhir (${latestVersion(doc, sop)}).`);
  }
  const now = iso(ctx);
  const draft: Sop = {
    ...sop,
    status: "draft",
    meta: { ...sop.meta, version, revisedAt: now.slice(0, 10) },
    approval: { owner: { accountId: actor.id, name: actor.name, title: actor.title }, changeDescription: description.trim(), changedSections: sections.trim() || undefined },
  };
  const id = uid("dr");
  const nextDoc: DocRecord = {
    ...doc,
    updatedAt: now,
    activeDraftId: id,
    drafts: [{ id, name: `Draf ${version}`, updatedAt: now, sop: draft }, ...doc.drafts],
  };
  const ws = logDoc(putDoc(ctx.ws, nextDoc), doc.id, actor, "version-created", `Draf versi ${version} dibuat: ${description.trim()}`, now);
  return { ok: true, workspace: ws, sop: draft, notice: `Draf versi ${version} dibuat. Nomor SOP tetap sama.` };
}

/** Memulihkan isi versi lama sebagai draf baru. Selalu berstatus Draf dengan versi yang lebih tinggi, tanpa cap lama. */
export function restoreVersion(ctx: Ctx, versionId: string): Result {
  const doc = editable(ctx);
  if (!doc) return fail(cannotEdit);
  const ver = doc.versions.find((v) => v.id === versionId);
  if (!ver) return fail("Versi tidak ditemukan.");
  const now = iso(ctx);
  const version = bumpVersion(latestVersion(doc, ctx.sop), "minor");
  const restored: Sop = {
    ...ver.sop,
    status: "draft",
    meta: { ...ver.sop.meta, version, revisedAt: now.slice(0, 10) },
    approval: {
      /* pemilik tetap pemilik dokumen, bukan pemulih: kalau tidak, pemilik tidak bisa mengajukan draf ini */
      owner: ctx.sop.approval.owner?.accountId === doc.ownerId
        ? ctx.sop.approval.owner
        : { accountId: doc.ownerId, name: doc.ownerName, title: ctx.actor.id === doc.ownerId ? ctx.actor.title : "" },
      changeDescription: `Memulihkan isi dari v${ver.version}`,
    },
  };
  const id = uid("dr");
  const saved = saveActive(doc, ctx.sop, now);
  const nextDoc: DocRecord = {
    ...saved,
    activeDraftId: id,
    drafts: [...saved.drafts, { id, name: `Draf dari v${ver.version}`, updatedAt: now, sop: restored }],
    history: [historyOf(ctx.actor, `${ctx.actor.name} memulihkan v${ver.version} sebagai draf baru`), ...doc.history],
  };
  const ws = logDoc(putDoc(ctx.ws, nextDoc), doc.id, ctx.actor, "version-restored", `Isi v${ver.version} dipulihkan sebagai draf versi ${version}`, now);
  return { ok: true, workspace: ws, sop: restored, notice: `Isi v${ver.version} dipulihkan sebagai draf versi ${version}.` };
}

/* ---------- impor ---------- */

export function importSop(ctx: Ctx, imported: Sop): Result {
  const doc = editable(ctx);
  if (!doc) return fail(cannotEdit);
  const now = iso(ctx);
  const sop = sanitizeImportedSop(imported, ctx.sop);
  const nextDoc: DocRecord = {
    ...saveActive(doc, sop, now),
    title: sop.meta.title || "SOP tanpa judul",
    history: [historyOf(ctx.actor, `${ctx.actor.name} mengimpor berkas JSON`), ...doc.history],
  };
  const ws = logDoc(putDoc(ctx.ws, nextDoc), doc.id, ctx.actor, "imported", `Mengimpor JSON dengan ${sop.steps.length} langkah`, now);
  return {
    ok: true,
    workspace: ws,
    sop,
    notice: `Berkas dimuat: ${sop.steps.length} langkah. Nomor, versi, status, dan persetujuan tetap milik dokumen ini. Tekan Urungkan untuk membatalkan.`,
  };
}

/* ---------- bagikan (hanya pemilik) ---------- */

type ShareCtx = { ws: WorkspaceState; docId: string; actor: Account; now?: string };

function ownerDoc(c: ShareCtx): DocRecord | null {
  const doc = c.ws.docs[c.docId];
  return doc && myRoleOf(doc, c.actor.id) === "Pemilik" ? doc : null;
}

export function addShare(c: ShareCtx, target: Account, role: Exclude<ShareRole, "Pemilik">): Result {
  const doc = ownerDoc(c);
  if (!doc) return fail("Hanya pemilik dokumen yang dapat membagikan SOP.");
  if (target.id === doc.ownerId || doc.shares.some((s) => s.accountId === target.id)) return fail(`${target.name} sudah memiliki akses.`);
  const nextDoc: DocRecord = {
    ...doc,
    shared: true,
    shares: [...doc.shares, { id: uid("sh"), initials: initialsOf(target.name), name: target.name, role, accountId: target.id }],
  };
  const ws = logDoc(putDoc(c.ws, nextDoc), doc.id, c.actor, "shared", `SOP dibagikan kepada ${target.name} dengan izin ${role}`, c.now);
  return { ok: true, workspace: ws, notice: `Dibagikan kepada ${target.name}.` };
}

export function changeShareRole(c: ShareCtx, shareId: string, role: Exclude<ShareRole, "Pemilik">): Result {
  const doc = ownerDoc(c);
  const share = doc?.shares.find((s) => s.id === shareId && s.role !== "Pemilik");
  if (!doc || !share) return fail("Hanya pemilik dokumen yang dapat mengubah izin.");
  const nextDoc = { ...doc, shares: doc.shares.map((s) => (s.id === shareId ? { ...s, role } : s)) };
  const ws = logDoc(putDoc(c.ws, nextDoc), doc.id, c.actor, "share-changed", `Izin ${share.name} diubah menjadi ${role}`, c.now);
  return { ok: true, workspace: ws, notice: `Izin ${share.name} diubah.` };
}

export function removeShare(c: ShareCtx, shareId: string): Result {
  const doc = ownerDoc(c);
  const share = doc?.shares.find((s) => s.id === shareId && s.role !== "Pemilik");
  if (!doc || !share) return fail("Hanya pemilik dokumen yang dapat mencabut izin.");
  if (share.accountId && pendingDecisionBy(doc)?.accountId === share.accountId) {
    return fail(`${share.name} sedang ditunggu keputusannya; izinnya tidak bisa dicabut sampai keputusan diberikan.`);
  }
  const shares = doc.shares.filter((s) => s.id !== shareId);
  const nextDoc = { ...doc, shares, shared: shares.some((s) => s.role !== "Pemilik") };
  const ws = logDoc(putDoc(c.ws, nextDoc), doc.id, c.actor, "share-revoked", `Izin ${share.name} dicabut`, c.now);
  return { ok: true, workspace: ws, notice: `Izin ${share.name} dicabut.` };
}

/* ---------- draf ---------- */

export function createDraft(ctx: Ctx): Result {
  const doc = editable(ctx);
  if (!doc) return fail(cannotEdit);
  const now = iso(ctx);
  const id = uid("dr");
  const saved = saveActive(doc, ctx.sop, now);
  const sourceName = doc.drafts.find((d) => d.id === doc.activeDraftId)?.name || "draf";
  const name = `Salinan dari ${sourceName}`;
  const nextDoc = { ...saved, activeDraftId: id, drafts: [...saved.drafts, { id, name, updatedAt: now, sop: ctx.sop }] };
  return { ok: true, workspace: logDoc(putDoc(ctx.ws, nextDoc), doc.id, ctx.actor, "draft-created", `Draf "${name}" dibuat`, now), notice: `Draf "${name}" dibuat dari isi saat ini.` };
}

export function selectDraft(ctx: Ctx, draftId: string): Result {
  const doc = editable(ctx);
  const target = doc?.drafts.find((d) => d.id === draftId);
  if (!doc || !target) return fail(cannotEdit);
  const saved = saveActive(doc, ctx.sop, iso(ctx));
  return { ok: true, workspace: putDoc(ctx.ws, { ...saved, activeDraftId: draftId }), sop: target.sop, notice: "" };
}

export function renameDraft(ctx: Ctx, draftId: string, name: string): Result {
  const doc = editable(ctx);
  if (!doc) return fail(cannotEdit);
  const nextDoc = { ...doc, drafts: doc.drafts.map((d) => (d.id === draftId ? { ...d, name } : d)) };
  return { ok: true, workspace: putDoc(ctx.ws, nextDoc), notice: "" };
}

export function duplicateDraft(ctx: Ctx, draftId: string): Result {
  const doc = editable(ctx);
  const src = doc?.drafts.find((d) => d.id === draftId);
  if (!doc || !src) return fail(cannotEdit);
  const now = iso(ctx);
  const copy = { id: uid("dr"), name: `${src.name} (salinan)`, updatedAt: now, sop: src.id === doc.activeDraftId ? ctx.sop : src.sop };
  const drafts = [...doc.drafts];
  drafts.splice(drafts.findIndex((d) => d.id === draftId) + 1, 0, copy);
  return { ok: true, workspace: putDoc(ctx.ws, { ...doc, drafts }), notice: "" };
}

/** Draf hanya salah satu salinan kerja; nomor SOP milik dokumen dan tidak ikut hilang. */
export function deleteDraft(ctx: Ctx, draftId: string): Result {
  const doc = editable(ctx);
  const gone = doc?.drafts.find((d) => d.id === draftId);
  if (!doc || !gone) return fail(cannotEdit);
  if (doc.drafts.length <= 1 || doc.activeDraftId === draftId) return fail("Draf aktif atau satu-satunya draf tidak bisa dihapus.");
  const nextDoc = { ...doc, drafts: doc.drafts.filter((d) => d.id !== draftId) };
  return { ok: true, workspace: logDoc(putDoc(ctx.ws, nextDoc), doc.id, ctx.actor, "draft-deleted", `Draf "${gone.name}" dihapus`, ctx.now), notice: "" };
}

/** Menetapkan titik versi dari draf yang sedang dikerjakan (di luar alur terbit; tidak mengubah status). */
export function lockVersion(ctx: Ctx, version: string, note: string): Result {
  const doc = editable(ctx);
  if (!doc) return fail(cannotEdit);
  if (!isValidVersion(version) || doc.versions.some((v) => v.version === version)) return fail("Nomor versi tidak valid atau sudah dipakai.");
  const now = iso(ctx);
  const cur = doc.drafts.find((d) => d.id === doc.activeDraftId);
  const sop: Sop = { ...ctx.sop, meta: { ...ctx.sop.meta, version } };
  const id = uid("dr");
  const nextDoc: DocRecord = {
    ...doc,
    updatedAt: now,
    activeDraftId: id,
    drafts: [{ id, name: `Draf dari v${version}`, updatedAt: now, sop }, ...doc.drafts.filter((d) => d.id !== doc.activeDraftId)],
    versions: [{ id: uid("ver"), version, label: cur?.name ?? "Final", note: note.trim(), createdAt: now, sop }, ...doc.versions],
    history: [historyOf(ctx.actor, `${ctx.actor.name} menetapkan ${cur?.name ?? "draf"} sebagai v${version}${note.trim() ? ` (${note.trim()})` : ""}`), ...doc.history],
  };
  return { ok: true, workspace: logDoc(putDoc(ctx.ws, nextDoc), doc.id, ctx.actor, "version-created", `Versi ${version} ditetapkan dari draf`, now), sop, notice: "" };
}
