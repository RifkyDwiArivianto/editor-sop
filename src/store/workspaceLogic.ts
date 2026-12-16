import { SAMPLE_ACCOUNTS, accountById, type Account } from "@/domain/accounts";
import { isAuditEntry, makeAudit, upgradeLegacyAudit, type AuditEntry } from "@/domain/audit";
import { FALLBACK_UNIT_CODE, normalizeConfig } from "@/domain/config";
import { parseSop } from "@/domain/migrate";
import { allocateNumber, type Counters } from "@/domain/numbering";
import { SCHEMA_VERSION, type Sop } from "@/domain/sop";
import {
  WORKSPACE_VERSION,
  collectNumbers,
  emptyWorkspace,
  initialsOf,
  type DocRecord,
  type ShareEntry,
  type ShareRole,
  type WorkspaceState,
} from "./workspace";

const SHARE_ROLES: readonly ShareRole[] = ["Pemilik", "Dapat menyunting", "Dapat melihat"];
const SYSTEM = { id: "", name: "Sistem" };
/** nama pemilik yang dipakai versi lama sebelum ada login */
const LEGACY_OWNER_NAMES = new Set(["", "Nama Pengguna", "Anda"]);

type Loose = Record<string, unknown>;
const isObj = (x: unknown): x is Loose => typeof x === "object" && x !== null && !Array.isArray(x);

/** SOP di dalam draf dan versi disimpan mentah; naikkan ke skema terbaru. Bila gagal, data asli dibiarkan. */
function upgradeSop(sop: Sop): Sop {
  if (sop && (sop as { schemaVersion?: number }).schemaVersion === SCHEMA_VERSION) return sop;
  const res = parseSop(sop);
  return res.ok ? res.sop : sop;
}

function normalizeCounters(raw: unknown): Counters {
  const out: Counters = {};
  if (!isObj(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "number" && Number.isInteger(v) && v > 0) out[k] = v;
  }
  return out;
}

const firstNumber = (list: { sop: Sop }[]) => list.map((e) => e.sop?.meta?.number ?? "").find((n) => n.trim() !== "") ?? "";

/**
 * Menaikkan data workspace dari bentuk apa pun yang pernah disimpan ke bentuk terbaru; tidak pernah gagal.
 * Idempoten: migrasi ulang hasil migrasi tidak mengubah apa pun. `fallbackOwner` hanya dipakai untuk
 * dokumen lama yang pemiliknya tidak dikenal (sebelum ada login).
 */
export function migrateWorkspace(raw: unknown, fallbackOwner: Account | null = null): WorkspaceState {
  if (!isObj(raw) || !Array.isArray(raw.folders) || !isObj(raw.docs)) return emptyWorkspace();

  const config = normalizeConfig(raw.config);
  let counters = normalizeCounters(raw.counters);
  let audit: AuditEntry[] = Array.isArray(raw.audit) ? raw.audit.filter(isAuditEntry) : [];
  const knownAudit = new Set(audit.map((e) => e.id));
  const docs: Record<string, DocRecord> = {};
  const needNumber: string[] = [];

  for (const [id, d0] of Object.entries(raw.docs)) {
    if (!isObj(d0)) continue;
    const d = d0 as unknown as DocRecord & { audit?: unknown };
    const drafts = (Array.isArray(d.drafts) ? d.drafts : []).map((dr) => ({ ...dr, sop: upgradeSop(dr.sop) }));
    const versions = (Array.isArray(d.versions) ? d.versions : []).map((v) => ({ ...v, sop: upgradeSop(v.sop) }));

    const nameIn = typeof d.ownerName === "string" ? d.ownerName : "";
    const owner =
      (typeof d.ownerId === "string" && d.ownerId ? accountById(d.ownerId) : undefined) ??
      SAMPLE_ACCOUNTS.find((a) => a.name === nameIn) ??
      (LEGACY_OWNER_NAMES.has(nameIn) ? fallbackOwner : null) ??
      undefined;
    const ownerId = typeof d.ownerId === "string" && d.ownerId ? d.ownerId : owner?.id ?? "";
    const ownerName = owner?.name ?? nameIn;

    const shares: ShareEntry[] = (Array.isArray(d.shares) ? d.shares : []).map((s) => {
      if (s.role === "Pemilik") return { ...s, accountId: ownerId || s.accountId, name: ownerName || s.name, initials: initialsOf(ownerName || s.name) };
      const accountId = typeof s.accountId === "string" && s.accountId ? s.accountId : SAMPLE_ACCOUNTS.find((a) => a.name === s.name)?.id;
      return { ...s, role: SHARE_ROLES.includes(s.role) ? s.role : "Dapat melihat", ...(accountId ? { accountId } : {}) };
    });
    if (!shares.some((s) => s.role === "Pemilik")) {
      shares.unshift({ id: "sh-owner", initials: initialsOf(ownerName), name: ownerName, role: "Pemilik", accountId: ownerId });
    }

    const number = typeof d.number === "string" && d.number.trim() ? d.number : firstNumber(drafts) || firstNumber(versions);
    if (Array.isArray(d.audit)) {
      for (const e of d.audit) {
        const up = upgradeLegacyAudit(e, { docId: id, number });
        if (up && !knownAudit.has(up.id)) {
          knownAudit.add(up.id);
          audit = [...audit, up];
        }
      }
    }
    /* bidang lama (stageIndex, myRole, audit per dokumen) sengaja tidak dibawa: status dan peran kini dihitung */
    docs[id] = {
      id,
      title: typeof d.title === "string" ? d.title : "SOP tanpa judul",
      number,
      folderId: typeof d.folderId === "string" ? d.folderId : null,
      updatedAt: typeof d.updatedAt === "string" ? d.updatedAt : "",
      shared: shares.some((s) => s.role !== "Pemilik"),
      activeDraftId: typeof d.activeDraftId === "string" ? d.activeDraftId : (drafts[0]?.id ?? ""),
      drafts,
      versions,
      history: Array.isArray(d.history) ? d.history : [],
      comments: Array.isArray(d.comments) ? d.comments : [],
      shares,
      ownerId,
      ownerName,
      ownerDepartmentId:
        "ownerDepartmentId" in d
          ? ((d as { ownerDepartmentId?: string | null }).ownerDepartmentId ?? null)
          : (SAMPLE_ACCOUNTS.find((a) => a.id === ownerId)?.departmentId ?? null),
    };
    if (!number) needNumber.push(id);
  }

  let ws: WorkspaceState = { schemaVersion: WORKSPACE_VERSION, folders: raw.folders as WorkspaceState["folders"], docs, config, counters, audit };

  /* dokumen lama tanpa nomor: urut menurut waktu ubah supaya nomor tidak bertabrakan */
  needNumber.sort((a, b) => docs[a].updatedAt.localeCompare(docs[b].updatedAt));
  for (const id of needNumber) {
    const doc = ws.docs[id];
    const dept = SAMPLE_ACCOUNTS.find((a) => a.id === doc.ownerId)?.departmentId;
    const deptCfg = config.departments.find((x) => x.id === dept);
    const sopUnit = doc.drafts[0]?.sop.meta.unit.trim().toLowerCase();
    const byUnit = config.departments.find((x) => x.name.toLowerCase() === sopUnit || x.code.toLowerCase() === sopUnit);
    const unitCode = deptCfg?.code ?? byUnit?.code ?? FALLBACK_UNIT_CODE;
    const when = new Date(doc.updatedAt);
    const year = Number.isNaN(when.getTime()) ? new Date().getFullYear() : when.getFullYear();
    const alloc = allocateNumber({ pattern: config.numberPattern, unitCode, year, counters, taken: collectNumbers(ws) });
    counters = alloc.counters;
    const fill = (s: Sop): Sop => (s.meta.number.trim() === "" ? { ...s, meta: { ...s.meta, number: alloc.number } } : s);
    const next: DocRecord = {
      ...doc,
      number: alloc.number,
      drafts: doc.drafts.map((x) => ({ ...x, sop: fill(x.sop) })),
      versions: doc.versions.map((x) => ({ ...x, sop: fill(x.sop) })),
    };
    ws = {
      ...ws,
      counters,
      docs: { ...ws.docs, [id]: next },
      audit: [...ws.audit.map((e) => (e.docId === id && e.number === "" ? { ...e, number: alloc.number } : e)), makeAudit("number-assigned", SYSTEM, { docId: id, number: alloc.number }, `Nomor ${alloc.number} diberikan saat pembaruan data`)],
    };
  }
  return ws;
}
