import { parseSop, type ParseResult } from "@/domain/migrate";
import type { Sop } from "@/domain/sop";

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

export function downloadSopJson(sop: Sop) {
  const blob = new Blob([JSON.stringify(sop, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slugify(sop.meta.title) || "sop"}.sop.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function readSopFile(file: File): Promise<ParseResult> {
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    return { ok: false, error: "Berkas bukan JSON yang valid. Pilih berkas .json hasil ekspor dari Editor SOP Visual." };
  }
  return parseSop(raw);
}

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

export { formatDate } from "./format";

/** Memperkecil gambar logo (maks. 240 px pada sisi terpanjang) menjadi PNG data URL agar berkas SOP tetap ringan. */
export async function logoFromFile(file: File): Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }> {
  if (!file.type.startsWith("image/")) return { ok: false, error: "Berkas bukan gambar. Pilih logo berformat PNG, JPG, atau SVG." };
  if (file.size > 3 * 1024 * 1024) return { ok: false, error: "Gambar terlalu besar (maksimal 3 MB). Pilih logo yang lebih kecil." };
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("decode"));
      el.src = url;
    });
    const MAX = 240;
    const w0 = img.naturalWidth || MAX;
    const h0 = img.naturalHeight || MAX;
    const k = Math.min(1, MAX / Math.max(w0, h0));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w0 * k));
    canvas.height = Math.max(1, Math.round(h0 * k));
    const ctx = canvas.getContext("2d");
    if (!ctx) return { ok: false, error: "Browser tidak bisa memproses gambar ini." };
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { ok: true, dataUrl: canvas.toDataURL("image/png") };
  } catch {
    return { ok: false, error: "Gambar tidak bisa dibaca. Coba berkas PNG atau JPG lain." };
  } finally {
    URL.revokeObjectURL(url);
  }
}
