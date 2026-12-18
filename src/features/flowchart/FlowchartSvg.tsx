import { useId } from "react";
import { labelMetrics, type Layout, type NodeBox } from "@/domain/layout";
import type { Step } from "@/domain/sop";
import { wrapLines } from "@/domain/text";

interface Props {
  layout: Layout;
  steps: Step[];
  /** "text": teks langkah di dalam simbol + lencana nomor. "number": hanya nomor (untuk dokumen, uraian ada di tabel). "label": kata kunci singkat di dalam simbol. */
  mode: "text" | "number" | "label";
  /** cetak hitam-putih: keputusan dan dokumen berlatar putih, tanpa tanda seru titik kontrol */
  mono?: boolean;
  /** warna garis tabel (header, lajur, baris); bawaan tinta */
  gridColor?: string;
  /** hanya gambar baris [start, end) beserta header (untuk satu halaman cetak) */
  rows?: [number, number];
  /** judul pita atas header lajur, mis. "Pelaksana" */
  groupLabel?: string;
  rowLines?: boolean;
  /** ukuran huruf teks simbol (default 11; di editor 12) */
  fontSize?: number;
  /** gambar memenuhi lebar wadah (untuk thumbnail), bukan ukuran asli */
  fit?: "meet" | "slice";
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  ariaLabel: string;
}

const INK = "var(--color-ink)";
const FONT = 11;

function shapeColors(type: Step["type"], mono = false) {
  if (mono && (type === "decision" || type === "document")) return { fill: "#fff", stroke: INK, text: INK };
  switch (type) {
    case "start":
    case "end":
      return { fill: "#e8edf7", stroke: INK, text: INK };
    case "decision":
      return { fill: "var(--color-decision-soft)", stroke: "var(--color-decision)", text: INK };
    case "document":
      return { fill: "var(--color-doc-soft)", stroke: "var(--color-doc)", text: INK };
    default:
      return { fill: "#fff", stroke: INK, text: INK };
  }
}

function Shape({ n, selected, mono }: { n: NodeBox; selected: boolean; mono: boolean }) {
  const c = shapeColors(n.type, mono);
  const isTerminator = n.type === "start" || n.type === "end";
  const common = { fill: c.fill, stroke: selected ? "var(--color-action)" : c.stroke, strokeWidth: selected ? 2.5 : isTerminator ? 1.75 : 1.25 };
  const { x, y, w, h } = n;
  if (n.type === "decision") return <polygon points={`${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}`} {...common} />;
  if (n.type === "document") {
    const d = `M${x},${y} H${x + w} V${y + h - 8} C${x + w * 0.75},${y + h - 16} ${x + w * 0.75},${y + h} ${x + w * 0.5},${y + h - 8} S${x + w * 0.25},${y + h - 16} ${x},${y + h - 8} Z`;
    return <path d={d} {...common} />;
  }
  return <rect x={x} y={y} width={w} height={h} rx={n.type === "process" ? 3 : h / 2} {...common} />;
}

export default function FlowchartSvg({ layout: L, steps, mode, mono = false, gridColor, rows, groupLabel, rowLines, fontSize = FONT, fit, selectedId, onSelect, ariaLabel }: Props) {
  const GRID = gridColor ?? INK;
  const markerId = `arrow-${useId().replace(/:/g, "")}`;
  const [r0, r1] = rows ?? [0, L.rows.length];
  const bodyTop = L.rows[r0]?.top ?? L.headerHeight;
  const bodyBottom = r1 > r0 ? L.rows[r1 - 1].top + L.rows[r1 - 1].height : bodyTop;
  const height = L.headerHeight + (bodyBottom - bodyTop);
  const shift = bodyTop - L.headerHeight;
  const numbers = new Map(steps.map((s, i) => [s.id, i + 1]));
  const byId = new Map(steps.map((s) => [s.id, s]));
  const band = groupLabel ? L.headerHeight / 2 : 0;
  const inRange = (n: NodeBox) => n.row >= r0 && n.row < r1;
  const charW = (5.9 * fontSize) / FONT;
  const lineH = (13 * fontSize) / FONT;

  return (
    <svg role={onSelect ? "group" : "img"} aria-label={ariaLabel} {...(fit ? { preserveAspectRatio: fit === "slice" ? "xMidYMin slice" : "xMidYMin meet" } : { width: L.width, height })} viewBox={`0 0 ${L.width} ${height}`} style={{ display: "block", maxWidth: fit ? "100%" : "none", fontFamily: "inherit" }}>
      <defs>
        <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" fill={INK} />
        </marker>
        <clipPath id={`${markerId}-clip`}>
          <rect x={0} y={L.headerHeight} width={L.width} height={bodyBottom - bodyTop} />
        </clipPath>
      </defs>

      {/* header lajur */}
      <rect x={0} y={0} width={L.width} height={L.headerHeight} fill="var(--color-head)" />
      {groupLabel && (
        <>
          <text x={L.width / 2} y={band / 2 + 4} textAnchor="middle" fontSize={FONT} fontWeight={600} fill={INK}>
            {groupLabel}
          </text>
          <line x1={0} x2={L.width} y1={band} y2={band} stroke={GRID} />
        </>
      )}
      {L.lanes.map((lane) => {
        /* dokumen cetak: nama lajur boleh dua baris, agar jabatan panjang terbaca utuh */
        const wrap = mono;
        const max = wrap ? Math.max(6, Math.floor(lane.w / 5.3)) : Math.max(4, Math.floor(lane.w / 6.4));
        const parts = wrap ? wrapLines(lane.name, max, 2) : [lane.name.length > max ? `${lane.name.slice(0, max - 1)}…` : lane.name];
        const name = parts.join(" ");
        const hs = wrap ? 10 : FONT;
        return (
          <g key={lane.id}>
            <text textAnchor="middle" fontSize={hs} fontWeight={600} fill={INK}>
              {(parts.length ? parts : ["(tanpa nama)"]).map((ln, i, all) => (
                <tspan key={i} x={lane.x + lane.w / 2} y={band + (L.headerHeight - band) / 2 + 4 - ((all.length - 1) * (hs + 1)) / 2 + i * (hs + 1)}>{ln}</tspan>
              ))}
              <title>{lane.name || name}</title>
            </text>
            {lane.x > 0 && <line x1={lane.x} x2={lane.x} y1={band} y2={height} stroke={rowLines ? GRID : "var(--color-line-strong)"} />}
          </g>
        );
      })}
      <line x1={0} x2={L.width} y1={L.headerHeight} y2={L.headerHeight} stroke={GRID} />
      {rowLines && <line x1={L.width - 0.5} x2={L.width - 0.5} y1={0} y2={height} stroke={GRID} />}

      <g clipPath={`url(#${markerId}-clip)`}>
        <g transform={`translate(0, ${-shift})`}>
          {rowLines &&
            L.rows.slice(r0, r1).map((r, i) => <line key={i} x1={0} x2={L.width} y1={r.top + r.height} y2={r.top + r.height} stroke={GRID} />)}

          {L.edges.map((e, i) => (
            <g key={`${e.from}-${e.to}-${i}`}>
              <path d={e.points.map((p, k) => `${k ? "L" : "M"}${p.x},${p.y}`).join(" ")} fill="none" stroke={INK} strokeWidth={1.25} strokeDasharray={e.back ? "4 3" : undefined} markerEnd={`url(#${markerId})`} />
              {e.label && e.labelAt && (
                <text x={e.labelAt.x} y={e.labelAt.y} textAnchor="middle" fontSize={Math.max(FONT, fontSize)} fill={INK} stroke="#fff" strokeWidth={3.5} paintOrder="stroke" fontWeight={600}>
                  {e.label}
                </text>
              )}
            </g>
          ))}

          {Object.values(L.nodes)
            .filter(inRange)
            .map((n) => {
              const s = byId.get(n.id)!;
              const num = numbers.get(n.id)!;
              const c = shapeColors(n.type, mono);
              const selected = selectedId === n.id;
              const inner = n.type === "decision" ? n.w * 0.56 : n.w - 14;
              /* mode label (dokumen cetak): tinggi simbol sudah disesuaikan layout, jadi teks tidak dipotong */
              const lines =
                mode === "number"
                  ? []
                  : mode === "label"
                    ? wrapLines(s.label?.trim() || s.text, labelMetrics(n.type, n.w, fontSize).maxChars, 99)
                    : wrapLines((s.label?.trim() || s.text), Math.max(4, Math.floor(inner / charW)), Math.max(1, Math.floor((n.h - 8) / lineH)));
              const y0 = n.y + n.h / 2 - ((lines.length - 1) * lineH) / 2 + 4;
              /* lencana: di sudut kiri atas bentuk. Pada belah ketupat, sudut kotak pembatas kosong, jadi lencana dipindah ke sisi miringnya. */
              const bx = n.type === "decision" ? n.x + n.w * 0.25 : n.x + 2;
              const by = n.type === "decision" ? n.y + n.h * 0.25 : n.y + 2;
              const interactive = !!onSelect;
              return (
                <g
                  key={n.id}
                  role={interactive ? "button" : undefined}
                  tabIndex={interactive ? 0 : undefined}
                  aria-label={interactive ? `Langkah ${num}: ${s.text || "tanpa uraian"}` : undefined}
                  style={interactive ? { cursor: "pointer" } : undefined}
                  onClick={interactive ? () => onSelect(n.id) : undefined}
                  onKeyDown={interactive ? (ev) => (ev.key === "Enter" || ev.key === " ") && (ev.preventDefault(), onSelect(n.id)) : undefined}
                >
                  <title>{`${num}. ${s.text}`}</title>
                  <Shape n={n} selected={selected} mono={mono} />
                  {s.controlPoint && !mono && (
                    <>
                      <circle cx={n.x + n.w - 3} cy={n.y + 3} r={7} fill="var(--color-decision)" stroke="#fff" strokeWidth={1} />
                      <text x={n.x + n.w - 3} y={n.y + 6} textAnchor="middle" fontSize={9} fontWeight={700} fill="#fff">!</text>
                    </>
                  )}
                  {mode === "number" ? (
                    <text x={n.x + n.w / 2} y={n.y + n.h / 2 + 4} textAnchor="middle" fontSize={FONT} fontWeight={600} fill={c.text}>
                      {num}
                    </text>
                  ) : (
                    <>
                      {lines.map((ln, i) => (
                        <text key={i} x={n.x + n.w / 2} y={y0 + i * lineH} textAnchor="middle" fontSize={fontSize} fill={c.text}>
                          {ln}
                        </text>
                      ))}
                      {mode === "text" && (
                        <>
                          <circle cx={bx} cy={by} r={10} fill="var(--color-action)" stroke="#fff" strokeWidth={1.5} />
                          <text x={bx} y={by + 4} textAnchor="middle" fontSize={FONT} fontWeight={600} fill="#fff">
                            {num}
                          </text>
                        </>
                      )}
                    </>
                  )}
                </g>
              );
            })}
        </g>
      </g>
    </svg>
  );
}
