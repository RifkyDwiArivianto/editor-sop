import { parseSop, type ParseResult } from "@/domain/migrate";
import { createEmptySop, uid, type Sop } from "@/domain/sop";

const key = (id: string) => `sop:${id}`;

/** null = belum pernah disimpan. Memakai sessionStorage sementara sebelum SOP terdaftar di server. */
export async function loadSop(id: string): Promise<ParseResult | null> {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(key(id));
    return raw === null ? null : parseSop(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function saveSop(sop: Sop): Promise<void> {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(key(sop.id), JSON.stringify(sop));
  window.sessionStorage.setItem("lastId", sop.id);
}

/** SOP kosong yang sudah disiapkan sementara sebelum editor mendaftarkannya ke server. */
export async function createBlankSopId(): Promise<string> {
  const sop = createEmptySop(uid("sop"));
  await saveSop(sop);
  return sop.id;
}

export async function lastSopId(): Promise<string | undefined> {
  if (typeof window === "undefined") return undefined;
  try {
    return window.sessionStorage.getItem("lastId") ?? undefined;
  } catch {
    return undefined;
  }
}
