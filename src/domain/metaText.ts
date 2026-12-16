import type { SopMeta } from "./sop";

/* Membaca data lama berbentuk daftar sekaligus bidang teks yang dipakai skema terbaru. */

type StringKey = { [K in keyof SopMeta]: SopMeta[K] extends string ? K : never }[keyof SopMeta];
export type TextMetaKey = StringKey;
export type LegacyTextKey = StringKey | "legalBasis" | "equipment" | "relations" | "qualifications" | "recording";

/** Kolom utama tiap bidang berentri; kolom lain dipertahankan menurut urutan baris. */
const PRIMARY = { relations: "text", qualifications: "text", recording: "name" } as const;
type EntryKey = keyof typeof PRIMARY;
const isEntryKey = (k: string): k is EntryKey => k in PRIMARY;
const isListKey = (k: string): k is "legalBasis" | "equipment" => k === "legalBasis" || k === "equipment";

export function metaAsText(meta: object, key: LegacyTextKey): string {
  const fields = meta as Record<string, unknown>;
  const value = fields[key];
  if (typeof value === "string") return value;
  if (isListKey(key) && Array.isArray(value)) return value.map(String).join("\n");
  if (isEntryKey(key) && Array.isArray(value)) {
    const col = PRIMARY[key];
    return value.map((entry) => {
      if (typeof entry !== "object" || entry === null) return "";
      const item = entry as Record<string, unknown>;
      return typeof item[col] === "string" ? item[col] : "";
    }).join("\n");
  }
  return "";
}

export function metaPatchFromText(meta: object, key: LegacyTextKey, text: string): Partial<SopMeta> {
  const value = (meta as Record<string, unknown>)[key];
  if (isListKey(key) && Array.isArray(value)) return { [key]: text.split("\n") } as Partial<SopMeta>;
  if (isEntryKey(key) && Array.isArray(value)) {
    const col = PRIMARY[key];
    const old = value as Record<string, string>[];
    const next = text.split("\n").map((line, i) => ({ ...blankEntry(key), ...old[i], [col]: line }));
    return { [key]: next } as Partial<SopMeta>;
  }
  return { [key]: text };
}

function blankEntry(key: EntryKey): Record<string, string> {
  if (key === "relations") return { number: "", text: "" };
  if (key === "qualifications") return { actorId: "", text: "" };
  return { name: "", owner: "", location: "", retention: "" };
}

/** Ada isi nyata (bukan hanya baris kosong)? */
export const metaHasText = (meta: SopMeta, key: LegacyTextKey): boolean => metaAsText(meta, key).trim() !== "";
