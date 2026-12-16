import type { ZodError } from "zod";
import { SCHEMA_VERSION, SopSchema, type Sop } from "./sop";

export type ParseResult = { ok: true; sop: Sop } | { ok: false; error: string };
export type Migration = (raw: Record<string, unknown>) => Record<string, unknown>;

/**
 * MIGRATIONS[n] mengubah data skema n menjadi skema n+1.
 * 1 → 2: menambah bidang berdefault.
 * 2 → 3: memindahkan teks pencatatan lama ke tabel terstruktur.
 * 3 → 4: menambah klasifikasi dokumen dan bagian yang diubah (berdefault kosong; zod yang mengisi).
 */
export const MIGRATIONS: Record<number, Migration> = {
  1: (raw) => raw,
  2: (raw) => {
    const meta = raw.meta;
    if (typeof meta !== "object" || meta === null || Array.isArray(meta)) return raw;
    const nextMeta = { ...(meta as Record<string, unknown>) };
    const existing = nextMeta.recordingRecords;
    const legacy = nextMeta.recording;
    if (!Array.isArray(existing) && typeof legacy === "string" && legacy.trim()) {
      nextMeta.recordingRecords = legacy
        .split(/\r?\n/)
        .map((name, i) => ({ id: `migrated-recording-${i + 1}`, name: name.trim(), responsible: "", location: "", retention: "" }))
        .filter((record) => record.name !== "");
      nextMeta.recording = "";
    }
    return { ...raw, meta: nextMeta };
  },
  3: (raw) => raw,
};

export function runMigrations(
  raw: Record<string, unknown>,
  from: number,
  to: number,
  migrations: Record<number, Migration> = MIGRATIONS,
): Record<string, unknown> {
  let data = raw;
  for (let v = from; v < to; v++) {
    const step = migrations[v];
    if (!step) throw new Error(`Tidak ada migrasi dari skema ${v}.`);
    data = { ...step(data), schemaVersion: v + 1 };
  }
  return data;
}

function pathToText(path: (string | number)[]): string {
  const [head, idx, ...rest] = path;
  const tail = rest.length ? ` (${rest.join(".")})` : "";
  if (head === "steps" && typeof idx === "number") return `langkah ${idx + 1}${tail}`;
  if (head === "actors" && typeof idx === "number") return `pelaksana ${idx + 1}${tail}`;
  if (head === "meta") return `informasi SOP${idx !== undefined ? ` (${idx})` : ""}`;
  return path.join(".") || "berkas";
}

export function formatIssues(error: ZodError): string {
  const shown = error.issues.slice(0, 3).map((i) => {
    const detail = i.code === "custom" ? i.message : "nilai tidak sesuai format";
    return `${pathToText(i.path)}: ${detail}`;
  });
  const more = error.issues.length > 3 ? ` dan ${error.issues.length - 3} masalah lain` : "";
  return `Berkas SOP tidak valid. ${shown.join("; ")}${more}.`;
}

export function parseSop(raw: unknown): ParseResult {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, error: "Berkas bukan data SOP yang valid." };
  }
  const version = (raw as { schemaVersion?: unknown }).schemaVersion;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    return { ok: false, error: "Berkas tidak memiliki versi skema. Kemungkinan bukan berkas dari Editor SOP Visual." };
  }
  if (version > SCHEMA_VERSION) {
    return { ok: false, error: `Berkas dibuat dengan versi aplikasi yang lebih baru (skema ${version}). Perbarui aplikasi lalu coba lagi.` };
  }
  let migrated: Record<string, unknown>;
  try {
    migrated = runMigrations(raw as Record<string, unknown>, version, SCHEMA_VERSION);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Migrasi gagal." };
  }
  const result = SopSchema.safeParse(migrated);
  return result.success ? { ok: true, sop: result.data } : { ok: false, error: formatIssues(result.error) };
}
