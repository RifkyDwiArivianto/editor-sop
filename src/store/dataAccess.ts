import type { ParseResult } from "@/domain/migrate";
import type { Sop } from "@/domain/sop";
import type { Account } from "@/domain/accounts";
import { mergeWorkspace } from "./merge";
import { loadSop as loadPendingSop } from "./persistence";
import { emptyWorkspace, normalizePrefs, type UiPrefs, type WorkspaceState } from "./workspace";
import { migrateWorkspace } from "./workspaceLogic";

/**
 * Satu-satunya pintu ke penyimpanan. Workspace dan preferensi ada di MySQL (lewat API);
 * sessionStorage hanya menampung SOP baru dari template/impor sementara sampai editor mendaftarkannya.
 */
export interface DataAccess {
  loadSop(id: string): Promise<ParseResult | null>;
  saveSop(sop: Sop): Promise<void>;
  lastSopId(accountId: string): Promise<string | undefined>;
  setLastSopId(accountId: string, id: string): Promise<void>;
  loadWorkspace(owner: Account): Promise<WorkspaceState>;
  saveWorkspace(ws: WorkspaceState): Promise<void>;
  loadUiPrefs(): Promise<UiPrefs>;
  saveUiPrefs(prefs: UiPrefs): Promise<void>;
  runApproval(local: WorkspaceState, request: ApprovalRequest): Promise<{ workspace: WorkspaceState; notice: string }>;
  /**
   * Tarik perubahan orang lain (mis. penolakan pemeriksa). null = tidak ada yang baru, atau `canApply()` false.
   * Keadaan internal (base, server, revisi) baru dimajukan bila hasilnya benar-benar dipakai; bila tidak, penarikan diulang berikutnya.
   */
  pullRemote(local: WorkspaceState, canApply: () => boolean): Promise<WorkspaceState | null>;
}

export interface ApprovalRequest {
  docId: string;
  action: "submit" | "withdraw" | "approve" | "reject";
  reason: string;
  seenSubmittedAt: string | null;
}

interface Stored { workspace: unknown; revision: number; adjusted?: boolean }

/** Sesi habis (401). Dibedakan dari galat lain agar editor bisa mengarahkan ke layar masuk. */
export class SessionExpiredError extends Error {}

async function api<T>(url: string, body?: unknown): Promise<{ status: number; data: T }> {
  const res = await fetch(url, body === undefined
    ? { cache: "no-store" }
    : { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (res.status === 401) throw new SessionExpiredError(data?.error ?? "Sesi berakhir. Silakan masuk lagi.");
  if (!res.ok && res.status !== 409) throw new Error(data?.error ?? "Server tidak bisa dihubungi.");
  return { status: res.status, data: data as T };
}

/** base = keadaan lokal yang sudah tersimpan; server = isi database terakhir yang diketahui. */
let base = emptyWorkspace();
let server = base;
let revision = 0;
let queue: Promise<unknown> = Promise.resolve();

/** Baca dan tulis diantrekan supaya tidak saling mendahului. */
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const next = queue.then(job, job);
  queue = next.catch(() => undefined);
  return next;
}

/** true = server mengubah sesuatu (mis. nomor SOP) setelah simpan terakhir; penarikan berikutnya tidak boleh dilewati. */
let needsRefresh = false;
const adjustedListeners = new Set<() => void>();
export function onServerAdjusted(listener: () => void): () => void {
  adjustedListeners.add(listener);
  return () => void adjustedListeners.delete(listener);
}

async function push(local: WorkspaceState): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const merged = mergeWorkspace(base, local, server);
    if (JSON.stringify(merged) === JSON.stringify(server)) return void (base = local);
    const { status, data } = await api<Stored>("/api/workspace", { workspace: merged, baseRevision: revision });
    revision = data.revision;
    if (status !== 409) {
      server = merged;
      base = local;
      /* server memberi nomor SOP yang berbeda dari usulan klien: tarik keadaan terbaru walau revisi tampak sama */
      if (data.adjusted) {
        needsRefresh = true;
        adjustedListeners.forEach((listener) => listener());
      }
      return;
    }
    server = migrateWorkspace(data.workspace);
  }
  throw new Error("Database sedang sibuk. Perubahan akan dicoba lagi pada suntingan berikutnya.");
}

const errorListeners = new Set<(message: string | null) => void>();
/** Pesan gagal simpan; null = simpan terakhir berhasil (pesan lama tidak berlaku lagi). */
export function onSaveError(listener: (message: string | null) => void): () => void {
  errorListeners.add(listener);
  return () => void errorListeners.delete(listener);
}

export const dataAccess: DataAccess = {
  async loadSop(id) {
    return loadPendingSop(id);
  },
  async saveSop() {
    /* penyuntingan SOP langsung disimpan ke MySQL lewat saveWorkspace */
  },
  async lastSopId() {
    return (await api<{ lastSopId: string | null }>("/api/preferences")).data.lastSopId ?? undefined;
  },
  async setLastSopId(_accountId, id) {
    await api("/api/preferences", { lastSopId: id });
  },
  /* gagal memuat harus melempar: workspace kosong sebagai pengganti bisa menimpa data */
  loadWorkspace(owner) {
    return enqueue(async () => {
      const { data } = await api<Stored>("/api/workspace");
      revision = data.revision;
      server = data.workspace ? migrateWorkspace(data.workspace, owner) : emptyWorkspace();
      base = server;
      return server;
    });
  },
  pullRemote(local, canApply) {
    return enqueue(async () => {
      const { data } = await api<Stored & { unchanged?: boolean }>(needsRefresh ? "/api/workspace" : `/api/workspace?since=${revision}`);
      if (data.unchanged || !data.workspace) return null;
      const incoming = migrateWorkspace(data.workspace);
      const merged = mergeWorkspace(base, local, incoming);
      /* pengguna sempat menyunting selama menunggu server: buang hasil ini tanpa menyentuh base/server/revisi */
      if (!canApply()) return null;
      revision = data.revision;
      server = incoming;
      base = incoming;
      needsRefresh = false;
      return merged;
    });
  },
  saveWorkspace(ws) {
    return enqueue(async () => {
      await push(ws);
      errorListeners.forEach((listener) => listener(null));
    }).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Gagal menyimpan ke database.";
      errorListeners.forEach((listener) => listener(message));
      throw error;
    });
  },
  /* simpan suntingan dulu, baru minta server menjalankan aksi terhadap isi yang tersimpan */
  runApproval(local, request) {
    return enqueue(async () => {
      await push(local);
      const res = await fetch("/api/approval", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request) });
      const data = await res.json().catch(() => null);
      if (res.status === 401) throw new SessionExpiredError(data?.error ?? "Sesi berakhir. Silakan masuk lagi.");
      if (!res.ok) throw new Error(data?.error ?? "Server tidak bisa dihubungi.");
      revision = data.revision;
      server = migrateWorkspace(data.workspace);
      base = server;
      return { workspace: server, notice: data.notice as string };
    });
  },
  async loadUiPrefs() {
    return normalizePrefs((await api<{ preferences: unknown }>("/api/preferences")).data.preferences);
  },
  async saveUiPrefs(prefs) {
    await api("/api/preferences", { preferences: prefs });
  },
};
