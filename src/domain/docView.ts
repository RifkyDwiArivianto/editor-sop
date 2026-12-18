import type { Sop, SopView } from "./sop";

/* Pengaturan tampilan dokumen cetak dan perhitungan ukuran halaman/kolom.
   Semuanya fungsi murni, supaya pratinjau, panel pengaturan, dan tes memakai angka yang sama. */

export type Orientation = "auto" | "portrait" | "landscape";
export type DocFont = "default" | "times" | "arial";
export type Density = "tight" | "normal" | "loose";

export interface DocShow {
  kop: boolean;
  identity: boolean;
  hideEmptyRows: boolean;
  quality: boolean; // kolom Mutu baku
  note: boolean; // kolom Keterangan
  header: boolean; // kepala halaman
  signature: boolean;
}

export interface DocView {
  orientation: Orientation;
  font: DocFont;
  fontPt: number;
  density: Density;
  show: DocShow;
}

export const MIN_PT = 8;
export const MAX_PT = 12;

export const DEFAULT_VIEW: DocView = {
  orientation: "auto",
  font: "default",
  fontPt: 9,
  density: "normal",
  show: { kop: true, identity: true, hideEmptyRows: false, quality: true, note: true, header: true, signature: true },
};

export const FONTS: Record<DocFont, { label: string; hint: string; body: string; heading: string }> = {
  default: { label: "Bawaan", hint: "Judul serif, isi sans", body: "var(--font-sans)", heading: "var(--font-serif)" },
  times: { label: "Times", hint: "Formal, lazim di instansi", body: '"Times New Roman", Tinos, Times, serif', heading: '"Times New Roman", Tinos, Times, serif' },
  arial: { label: "Arial", hint: "Netral, mudah dibaca kecil", body: "Arial, Arimo, Helvetica, sans-serif", heading: "Arial, Arimo, Helvetica, sans-serif" },
};

export const DENSITY: Record<Density, { label: string; cellPad: number; minRow: number }> = {
  tight: { label: "Rapat", cellPad: 2, minRow: 32 },
  normal: { label: "Normal", cellPad: 4, minRow: 40 },
  loose: { label: "Lega", cellPad: 8, minRow: 58 },
};

export function resolveView(v?: SopView): DocView {
  return {
    orientation: v?.orientation ?? DEFAULT_VIEW.orientation,
    font: v?.font ?? DEFAULT_VIEW.font,
    fontPt: v?.fontPt ?? DEFAULT_VIEW.fontPt,
    density: v?.density ?? DEFAULT_VIEW.density,
    show: { ...DEFAULT_VIEW.show, ...v?.show, kop: true, identity: true, quality: true, header: true },
  };
}

/* A4 pada 96 dpi; tinggi dikurangi sedikit agar tidak melahirkan halaman kosong saat dicetak. */
export const PAGE = { portrait: { w: 794, h: 1118 }, landscape: { w: 1122, h: 790 } } as const;
export const PAD = 44;
export const RUN_H = 22;

const BASE_HEAD_H = 44;
const BASE_SIG_H = 148;
const MIN_LANE = 60;
const MIN_URAIAN = 110;

export interface DocInfo {
  view: DocView;
  orient: "portrait" | "landscape";
  /** ukuran huruf yang dipakai (sudah dibatasi maksimum) */
  pt: number;
  /** ukuran huruf maksimum untuk kombinasi orientasi dan kolom saat ini */
  maxPt: number;
  fontPx: number;
  headH: number;
  sigH: number;
  pw: number;
  ph: number;
  cols: { no: number; uraian: number; lane: number; lanesTotal: number; quality: [number, number, number] | null; note: number; tableW: number };
  /** lajur terlalu sempit (kurang dari batas nyaman) pada orientasi ini */
  narrow: boolean;
  /** tabel tidak muat di lebar halaman walau uraian sudah dipersempit */
  overflow: boolean;
}

export function docInfo(sop: Sop): DocInfo {
  const view = resolveView(sop.view);
  const n = Math.max(1, sop.actors.length);
  const orient = view.orientation === "auto" ? (n <= 2 ? "portrait" : "landscape") : view.orientation;
  const portrait = orient === "portrait";
  const { w: pw, h: ph } = PAGE[orient];

  const maxPt = portrait && view.show.quality ? 10 : MAX_PT;
  const pt = Math.max(MIN_PT, Math.min(view.fontPt, maxPt));
  const k = Math.max(1, pt / 9);

  const no = Math.round(28 * k);
  /* lanskap punya ruang lebih: kolom mutu baku dan keterangan dilebarkan agar isian tidak terpotong per suku kata */
  const qBase = portrait ? [62, 42, 62] : [92, 68, 84];
  const quality = view.show.quality ? (qBase.map((v) => Math.round(v * k)) as [number, number, number]) : null;
  const note = view.show.note && sop.steps.some((st) => (st.note ?? "").trim() !== "") ? Math.round((portrait ? 66 : 96) * k) : 0;
  const fixed = no + (quality ? quality[0] + quality[1] + quality[2] : 0) + note;

  const room = pw - PAD * 2 - 2 - fixed;
  const urBase = portrait ? 190 : 200;
  const cap = portrait ? 130 : 112; // lajur dibatasi agar sisa lebar dipakai kolom Uraian
  let lane = Math.min(cap, Math.floor((room - urBase) / n));
  if (lane < MIN_LANE) lane = Math.max(40, Math.min(MIN_LANE, Math.floor((room - MIN_URAIAN) / n)));
  const uraianRaw = room - lane * n;
  const overflow = uraianRaw < MIN_URAIAN;
  const uraian = Math.max(MIN_URAIAN, uraianRaw);
  const lanesTotal = lane * n;

  return {
    view,
    orient,
    pt,
    maxPt,
    fontPx: (pt * 96) / 72,
    headH: Math.round(BASE_HEAD_H * k),
    sigH: Math.round(BASE_SIG_H * k),
    pw,
    ph,
    cols: { no, uraian, lane, lanesTotal, quality, note, tableW: no + uraian + lanesTotal + (quality ? quality[0] + quality[1] + quality[2] : 0) + note + 1 },
    narrow: lane < MIN_LANE || overflow,
    overflow,
  };
}
