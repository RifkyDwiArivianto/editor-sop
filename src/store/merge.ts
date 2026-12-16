import type { CommentEntry, CommentReply, DocRecord, HistoryEntry, WorkspaceState } from "./workspace";

export class ConflictError extends Error {
  constructor() {
    super("SOP ini baru saja diubah pengguna lain, jadi perubahan Anda belum tersimpan. Ekspor JSON bila perlu, lalu muat ulang halaman.");
  }
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

const DOC_EXCLUSIVE_FIELDS: readonly (keyof DocRecord)[] = [
  "title",
  "number",
  "folderId",
  "shared",
  "activeDraftId",
  "drafts",
  "versions",
  "shares",
  "ownerId",
  "ownerName",
  "ownerDepartmentId",
];

function mergeValue<T>(base: T, local: T, server: T): T {
  if (same(base, local)) return server;
  if (same(base, server) || same(local, server)) return local;
  throw new ConflictError();
}

function mergeReplies(base: CommentReply[], local: CommentReply[], server: CommentReply[]): CommentReply[] {
  if (same(base, local)) return server;
  if (same(base, server) || same(local, server)) return local;
  const known = new Set(server.map((r) => r.id));
  return [...server, ...local.filter((r) => !known.has(r.id))];
}

function mergeComments(base: CommentEntry[], local: CommentEntry[], server: CommentEntry[]): CommentEntry[] {
  if (same(base, local)) return server;
  if (same(base, server) || same(local, server)) return local;

  const baseById = new Map(base.map((c) => [c.id, c]));
  const localById = new Map(local.map((c) => [c.id, c]));
  const serverIds = new Set(server.map((c) => c.id));

  const mergedServer = server.map((sc) => {
    const lc = localById.get(sc.id);
    if (!lc) return sc;
    const bc = baseById.get(sc.id);
    return {
      ...sc,
      replies: mergeReplies(bc?.replies ?? [], lc.replies ?? [], sc.replies ?? []),
      resolved: mergeValue(bc?.resolved, lc.resolved, sc.resolved),
    };
  });

  // Komentar baru dari local (belum ada di server) diletakkan di depan sesuai urutan prepend UI.
  const addedLocal = local.filter((c) => !serverIds.has(c.id) && !baseById.has(c.id));
  return [...addedLocal, ...mergedServer];
}

function mergeHistory(base: HistoryEntry[], local: HistoryEntry[], server: HistoryEntry[]): HistoryEntry[] {
  if (same(base, local)) return server;
  if (same(base, server) || same(local, server)) return local;
  const serverIds = new Set(server.map((h) => h.id));
  const addedLocal = local.filter((h) => !serverIds.has(h.id));
  return [...addedLocal, ...server];
}

function mergeDoc(base: DocRecord, local: DocRecord, server: DocRecord): DocRecord {
  const out: DocRecord = { ...server };
  for (const field of DOC_EXCLUSIVE_FIELDS) {
    (out as unknown as Record<string, unknown>)[field] = mergeValue(base[field], local[field], server[field]);
  }
  if (local.comments !== undefined || server.comments !== undefined) {
    out.comments = mergeComments(base.comments ?? [], local.comments ?? [], server.comments ?? []);
  }
  if (local.history !== undefined || server.history !== undefined) {
    out.history = mergeHistory(base.history ?? [], local.history ?? [], server.history ?? []);
  }
  if (local.updatedAt !== undefined || server.updatedAt !== undefined) {
    const lTime = local.updatedAt ?? "";
    const sTime = server.updatedAt ?? "";
    out.updatedAt = lTime > sTime ? lTime : sTime;
  }
  return out;
}

/** Menerapkan selisih base → local di atas server. Objek yang diubah kedua pihak = konflik, tidak pernah ditimpa diam-diam. */
function mergeRecords<T>(
  base: Record<string, T>,
  local: Record<string, T>,
  server: Record<string, T>,
  onBothModified?: (b: T, l: T, s: T) => T,
): Record<string, T> {
  const out = { ...server };
  for (const id of new Set([...Object.keys(base), ...Object.keys(local)])) {
    if (same(base[id], local[id])) continue;
    if (!same(server[id], base[id]) && !same(server[id], local[id])) {
      if (onBothModified && base[id] !== undefined && local[id] !== undefined && server[id] !== undefined) {
        out[id] = onBothModified(base[id], local[id], server[id]);
        continue;
      }
      throw new ConflictError();
    }
    if (local[id] === undefined) delete out[id];
    else out[id] = local[id];
  }
  return out;
}

const byId = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((x) => [x.id, x]));

export function mergeWorkspace(base: WorkspaceState, local: WorkspaceState, server: WorkspaceState): WorkspaceState {
  const docs = mergeRecords(base.docs, local.docs, server.docs, mergeDoc);
  /* dua pengguna bisa mendapat nomor yang sama bila membuat SOP bersamaan */
  for (const [id, doc] of Object.entries(local.docs)) {
    if (!base.docs[id] && !server.docs[id] && Object.values(server.docs).some((d) => d.number === doc.number)) throw new ConflictError();
  }
  const counters = { ...server.counters };
  for (const [k, v] of Object.entries(local.counters)) counters[k] = Math.max(v, counters[k] ?? 0);
  const known = new Set(server.audit.map((e) => e.id));
  return {
    ...server,
    docs,
    counters,
    folders: Object.values(mergeRecords(byId(base.folders), byId(local.folders), byId(server.folders))),
    config: same(base.config, local.config) ? server.config : local.config,
    audit: [...server.audit, ...local.audit.filter((e) => !known.has(e.id))],
  };
}
