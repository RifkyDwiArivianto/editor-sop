/* Mengubah isian teks per-baris menjadi blok dokumen. Fungsi murni, diuji tanpa React. */

export type Block =
  | { kind: "para"; text: string }
  | { kind: "numbered"; items: string[] }
  | { kind: "bullets"; items: string[] }
  | { kind: "groups"; groups: { title: string; items: string[] }[] };

export type TextMode = "paragraph" | "numbered" | "bullets" | "groups" | "lines";

const lines = (text: string) => text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const stripBullet = (l: string) => l.replace(/^([-•*])\s+/, "");
const isBullet = (l: string) => /^([-•*])\s+/.test(l);
const stripNumber = (l: string) => l.replace(/^\d+[.)]\s+/, "");

/**
 * paragraph : teks apa adanya
 * lines     : satu baris per entri, tanpa tanda
 * numbered  : daftar bernomor (nomor lama di awal baris dibuang)
 * bullets   : daftar berpoin
 * groups    : baris biasa = judul kelompok, baris berawalan "- " = poin di bawahnya; tanpa "- " sama sekali = poin biasa
 */
export function toBlock(text: string, mode: TextMode): Block | null {
  const ls = lines(text);
  if (ls.length === 0) return null;
  switch (mode) {
    case "paragraph":
      return { kind: "para", text: ls.join("\n") };
    case "lines":
      return { kind: "para", text: ls.join("\n") };
    case "numbered":
      return { kind: "numbered", items: ls.map(stripNumber) };
    case "bullets":
      return { kind: "bullets", items: ls.map(stripBullet) };
    case "groups": {
      if (!ls.some(isBullet)) return { kind: "bullets", items: ls };
      const groups: { title: string; items: string[] }[] = [];
      for (const l of ls) {
        if (isBullet(l)) {
          if (groups.length === 0) groups.push({ title: "", items: [] });
          groups[groups.length - 1].items.push(stripBullet(l));
        } else groups.push({ title: l, items: [] });
      }
      return { kind: "groups", groups };
    }
  }
}

export const FORM_LABEL = { cetak: "Cetak", elektronik: "Elektronik (PDF)" } as const;

export function copyStatus(published: boolean, form: "cetak" | "elektronik"): string {
  if (!published) return "Tidak terkendali (draf)";
  return form === "cetak" ? "Terkendali" : "Tidak terkendali bila dicetak";
}

/** Tanggal ditetapkan: waktu pengesahan di aplikasi; bila belum ada tetapi SOP sudah terbit, tanggal revisi terakhir. */
export function establishedDate(approvedAt: string | undefined, published: boolean, revisionDates: string[]): string {
  if (approvedAt) return approvedAt.slice(0, 10);
  return published ? (revisionDates.filter(Boolean).at(-1) ?? "") : "";
}
