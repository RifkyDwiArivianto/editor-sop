import type { Sop, StepType } from "./sop";
import { wrapLines } from "./text";

export interface Point {
  x: number;
  y: number;
}

export interface LayoutOptions {
  laneWidth?: number;
  headerHeight?: number;
  minRowHeight?: number;
  /** tinggi baris minimum per baris (mis. hasil pengukuran teks tabel dokumen) */
  rowHeights?: number[];
  /** batas lebar simbol */
  nodeWidth?: number;
  /** simbol lebih kecil, dipakai di dokumen cetak */
  compact?: boolean;
  /** simbol dokumen cetak yang memuat teks singkat di dalamnya */
  labeled?: boolean;
  /** simbol lebih tinggi agar uraian panjang muat (tampilan di editor) */
  tall?: boolean;
  /** ukuran huruf teks simbol pada mode labeled (harus sama dengan fontSize FlowchartSvg); bawaan 9 */
  labelFontSize?: number;
}

export interface NodeBox {
  id: string;
  type: StepType;
  lane: number;
  row: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface EdgePath {
  from: string;
  to: string;
  label?: string;
  points: Point[];
  /** sisi mundur (loop) */
  back: boolean;
  labelAt?: Point;
}

export interface Layout {
  width: number;
  height: number;
  headerHeight: number;
  laneWidth: number;
  lanes: { id: string; name: string; x: number; w: number }[];
  rows: { top: number; height: number }[];
  nodes: Record<string, NodeBox>;
  edges: EdgePath[];
}

const SIZE: Record<"normal" | "compact" | "doc" | "tall", Record<StepType, number>> = {
  normal: { start: 36, end: 36, process: 52, document: 56, decision: 68 },
  compact: { start: 24, end: 24, process: 34, document: 38, decision: 46 },
  doc: { start: 24, end: 24, process: 34, document: 38, decision: 48 },
  tall: { start: 40, end: 40, process: 72, document: 76, decision: 92 },
};

/** Metrik teks di dalam simbol; dipakai bersama oleh layout (menghitung tinggi) dan FlowchartSvg (menggambar). */
export function labelMetrics(type: StepType, nodeW: number, fontSize: number) {
  const inner = type === "decision" ? nodeW * 0.56 : nodeW - 14;
  return { maxChars: Math.max(4, Math.floor(inner / ((5.9 * fontSize) / 11))), lineH: (13 * fontSize) / 11 };
}

/** Tinggi simbol agar seluruh teks muat tanpa dipotong; tidak pernah lebih kecil dari tinggi dasar. */
function fitHeight(type: StepType, base: number, lines: number, lineH: number) {
  const text = lines * lineH;
  switch (type) {
    case "decision":
      return Math.max(base, Math.ceil(text * 2.1) + 4);
    case "document":
      return Math.max(base, Math.ceil(text) + 20);
    case "process":
      return Math.max(base, Math.ceil(text) + 12);
    default:
      return Math.max(base, Math.ceil(text) + 8);
  }
}

interface RawEdge {
  from: string;
  to: string;
  label?: string;
  key: string;
}

/**
 * Fungsi murni SOP -> posisi simbol dan jalur panah.
 * 1. DFS mendeteksi sisi mundur (loop); sisi itu tidak ikut menghitung baris.
 * 2. Baris = longest-path layering; kolom = indeks pelaksana.
 * 3. Dua simbol di lajur dan baris yang sama: yang kedua turun satu baris.
 * 4. Panah memakai siku ortogonal; sisi mundur lewat koridor di tepi kanan lajur.
 */
export function layout(sop: Sop, opts: LayoutOptions = {}): Layout {
  const laneW = opts.laneWidth ?? 180;
  const headerH = opts.headerHeight ?? 32;
  const minRow = opts.minRowHeight ?? (opts.compact ? 60 : opts.tall ? 116 : 92);
  const heights = opts.labeled ? SIZE.doc : opts.compact ? SIZE.compact : opts.tall ? SIZE.tall : SIZE.normal;
  const margin = Math.min(22, Math.round(laneW * 0.1));
  const nodeW = Math.max(36, Math.min(laneW - margin * 2, opts.nodeWidth ?? Infinity));

  const laneOf = new Map(sop.actors.map((a, i) => [a.id, i]));
  const byId = new Map(sop.steps.map((s) => [s.id, s]));
  const order = new Map(sop.steps.map((s, i) => [s.id, i]));

  const edges: RawEdge[] = [];
  for (const s of sop.steps) {
    s.next.forEach((n, i) => {
      if (n.to && n.to !== s.id && byId.has(n.to)) edges.push({ from: s.id, to: n.to, label: n.label, key: `${s.id}:${i}` });
    });
  }
  const outOf = new Map<string, RawEdge[]>();
  for (const e of edges) outOf.set(e.from, [...(outOf.get(e.from) ?? []), e]);

  // 1. sisi mundur
  const state = new Map<string, 1 | 2>();
  const back = new Set<string>();
  const visit = (id: string) => {
    state.set(id, 1);
    for (const e of outOf.get(id) ?? []) {
      const st = state.get(e.to);
      if (st === 1) back.add(e.key);
      else if (!st) visit(e.to);
    }
    state.set(id, 2);
  };
  for (const s of [...sop.steps.filter((s) => s.type === "start"), ...sop.steps]) {
    if (!state.has(s.id)) visit(s.id);
  }

  // 2 + 3. baris
  const forward = edges.filter((e) => !back.has(e.key));
  const preds = new Map<string, string[]>();
  const succs = new Map<string, string[]>();
  for (const e of forward) {
    preds.set(e.to, [...(preds.get(e.to) ?? []), e.from]);
    succs.set(e.from, [...(succs.get(e.from) ?? []), e.to]);
  }
  const indeg = new Map(sop.steps.map((s) => [s.id, (preds.get(s.id) ?? []).length]));
  const rowOf = new Map<string, number>();
  const taken = new Set<string>();
  const ready = sop.steps.filter((s) => indeg.get(s.id) === 0).map((s) => s.id);
  while (ready.length) {
    ready.sort((a, b) => order.get(a)! - order.get(b)!);
    const id = ready.shift()!;
    const lane = laneOf.get(byId.get(id)!.actorId) ?? 0;
    let r = 0;
    for (const p of preds.get(id) ?? []) r = Math.max(r, (rowOf.get(p) ?? 0) + 1);
    while (taken.has(`${r}:${lane}`)) r++;
    rowOf.set(id, r);
    taken.add(`${r}:${lane}`);
    for (const t of succs.get(id) ?? []) {
      const d = indeg.get(t)! - 1;
      indeg.set(t, d);
      if (d === 0) ready.push(t);
    }
  }

  /* tinggi tiap simbol; di dokumen cetak mengikuti jumlah baris teks supaya tidak ada yang terpotong */
  const heightOf = new Map<string, number>();
  for (const s of sop.steps) {
    let h = heights[s.type];
    if (opts.labeled) {
      const fs = opts.labelFontSize ?? 9;
      const { maxChars, lineH } = labelMetrics(s.type, nodeW, fs);
      h = fitHeight(s.type, h, wrapLines(s.label?.trim() || s.text, maxChars, 99).length, lineH);
    }
    heightOf.set(s.id, h);
  }

  const rowCount = sop.steps.length ? Math.max(...rowOf.values()) + 1 : 0;
  const rows: Layout["rows"] = [];
  let top = headerH;
  /* simbol berteks di dokumen cetak: baris minimal setinggi simbol tertinggi di baris itu ditambah ruang napas */
  const needed: number[] = Array(rowCount).fill(0);
  if (opts.labeled) for (const s of sop.steps) needed[rowOf.get(s.id) ?? 0] = Math.max(needed[rowOf.get(s.id) ?? 0], heightOf.get(s.id)! + 14);
  for (let r = 0; r < rowCount; r++) {
    const height = Math.max(minRow, opts.rowHeights?.[r] ?? 0, needed[r]);
    rows.push({ top, height });
    top += height;
  }

  const nodes: Record<string, NodeBox> = {};
  for (const s of sop.steps) {
    const lane = laneOf.get(s.actorId) ?? 0;
    const row = rowOf.get(s.id) ?? 0;
    const h = heightOf.get(s.id)!;
    nodes[s.id] = {
      id: s.id,
      type: s.type,
      lane,
      row,
      x: lane * laneW + (laneW - nodeW) / 2,
      y: rows[row].top + (rows[row].height - h) / 2,
      w: nodeW,
      h,
    };
  }

  // 4. jalur panah
  const cx = (n: NodeBox) => n.x + n.w / 2;
  const cy = (n: NodeBox) => n.y + n.h / 2;
  const chan = (r: number) => rows[r].top + 6; // saluran masuk: tepat di atas baris r
  const chanOut = (r: number) => rows[r].top + rows[r].height - 6; // saluran keluar: tepat di bawah baris r (terpisah dari saluran masuk baris berikutnya)
  const fwdX = (lane: number) => (lane + 1) * laneW - margin * 0.3;
  const backX = (lane: number) => (lane + 1) * laneW - margin * 0.8; // jalur kembali di tepi luar lajur, terpisah dari jalur maju

  const sideClear = (a: NodeBox, b: NodeBox) => {
    if (a.type !== "decision" || a.lane === b.lane) return false;
    const [lo, hi] = a.lane < b.lane ? [a.lane + 1, b.lane] : [b.lane, a.lane - 1];
    for (let c = lo; c <= hi; c++) if (taken.has(`${a.row}:${c}`)) return false;
    for (let r = a.row + 1; r < b.row; r++) if (taken.has(`${r}:${b.lane}`)) return false;
    return true;
  };

  const labelsOf = new Map<string, Point[]>();
  const out: EdgePath[] = [];
  for (const e of edges) {
    const a = nodes[e.from];
    const b = nodes[e.to];
    const isBack = back.has(e.key);
    let pts: Point[];
    if (isBack) {
      const x = backX(a.lane);
      pts = [{ x: a.x + a.w, y: cy(a) }, { x, y: cy(a) }, { x, y: chan(b.row) }, { x: cx(b), y: chan(b.row) }, { x: cx(b), y: b.y }];
    } else if (a.lane === b.lane && b.row === a.row + 1) {
      pts = [{ x: cx(a), y: a.y + a.h }, { x: cx(b), y: b.y }];
    } else if (sideClear(a, b)) {
      const dir = b.lane > a.lane ? 1 : -1;
      pts = [{ x: dir > 0 ? a.x + a.w : a.x, y: cy(a) }, { x: cx(b), y: cy(a) }, { x: cx(b), y: b.y }];
    } else if (a.type === "decision" && b.lane >= a.lane) {
      // cabang yang tidak lurus ke bawah keluar dari sisi kanan keputusan, lewat koridor, supaya tidak berimpit dengan cabang lain
      const x = fwdX(a.lane);
      pts = [{ x: a.x + a.w, y: cy(a) }, { x, y: cy(a) }, { x, y: chan(b.row) }, { x: cx(b), y: chan(b.row) }, { x: cx(b), y: b.y }];
    } else if (b.row === a.row + 1) {
      pts = [{ x: cx(a), y: a.y + a.h }, { x: cx(a), y: chan(b.row) }, { x: cx(b), y: chan(b.row) }, { x: cx(b), y: b.y }];
    } else {
      const fx = fwdX(b.lane);
      pts = [
        { x: cx(a), y: a.y + a.h },
        { x: cx(a), y: chanOut(a.row) },
        { x: fx, y: chanOut(a.row) },
        { x: fx, y: chan(b.row) },
        { x: cx(b), y: chan(b.row) },
        { x: cx(b), y: b.y },
      ];
    }

    let labelAt: Point | undefined;
    if (e.label) {
      let at: Point;
      if (pts[1].y === pts[0].y) {
        // keluar dari sisi: taruh label dekat tikungan agar cabang yang berbagi segmen tidak bertumpuk
        const dir = Math.sign(pts[1].x - pts[0].x) || 1;
        const dist = Math.abs(pts[1].x - pts[0].x);
        at = { x: dist >= 56 ? pts[1].x - dir * 20 : pts[0].x + dir * 14, y: pts[0].y - 6 };
      } else {
        const moved = pts.find((p) => p.x !== pts[0].x);
        const side = moved && moved.x < pts[0].x ? -1 : 1;
        at = { x: pts[0].x + side * 13, y: pts[0].y + 11 };
      }
      // geser ke bawah/atas bila menabrak label lain dari simpul yang sama
      const used = labelsOf.get(e.from) ?? [];
      const step = pts[1].y === pts[0].y ? -12 : 12;
      while (used.some((u) => Math.abs(u.x - at.x) < 30 && Math.abs(u.y - at.y) < 11)) at = { x: at.x, y: at.y + step };
      labelsOf.set(e.from, [...used, at]);
      labelAt = at;
    }
    out.push({ from: e.from, to: e.to, label: e.label, points: pts, back: isBack, labelAt });
  }

  return {
    width: laneW * sop.actors.length,
    height: top,
    headerHeight: headerH,
    laneWidth: laneW,
    lanes: sop.actors.map((a, i) => ({ id: a.id, name: a.name, x: i * laneW, w: laneW })),
    rows,
    nodes,
    edges: out,
  };
}
