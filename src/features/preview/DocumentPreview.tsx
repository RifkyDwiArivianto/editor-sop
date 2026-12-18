"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { DENSITY, FONTS, PAD, PAGE, RUN_H, docInfo } from "@/domain/docView";
import { layout } from "@/domain/layout";
import { paginateWithLegend } from "@/domain/paginate";
import type { Sop, SopMeta, Step } from "@/domain/sop";
import FlowchartSvg from "../flowchart/FlowchartSvg";
import { BasisPage, CoverPage, KontrolBadge, LEGEND_H, Legend, PROC_TITLE_H, PageFooter, ProcedureTitle, RunHead, StatusMark, basisSections, hasText, type PageCtx } from "./DocPages";

type Item = { s: Step; n: number };

function hasBasisContent(sop: Sop) {
  const m = sop.meta;
  return [
    m.purpose,
    m.scope,
    m.legalBasis,
    m.relations,
    m.qualifications,
    m.equipment,
    m.warning,
  ].some(hasText)
    || sop.definitions.some((d) => hasText(d.term) || hasText(d.meaning))
    || m.recordingRecords.some((r) => hasText(r.name) || hasText(r.responsible) || hasText(r.location) || hasText(r.retention))
    || sop.relatedDocs.some((d) => hasText(d.name) || hasText(d.code));
}

/** Kode dokumen seperti FRM/KEU/02 tidak boleh terpotong di tengah. */
function NoBreakCodes({ text }: { text: string }) {
  const parts = text.split(/([A-Z]{2,}(?:[/-][A-Z0-9.]+)+)/g);
  return <>{parts.map((p, i) => (i % 2 ? <span key={i} style={{ whiteSpace: "nowrap" }}>{p}</span> : p))}</>;
}

function Lines({ items, field }: { items: Item[]; field: "completeness" | "duration" | "output" | "note" }) {
  const filled = items.filter((i) => hasText(i.s[field]));
  const multi = items.length > 1;
  return (
    <>
      {filled.map((i) => (
        <div key={i.s.id} style={{ whiteSpace: "pre-line" }}>
          {multi ? `${i.n}. ` : ""}
          <NoBreakCodes text={i.s[field] ?? ""} />
        </div>
      ))}
    </>
  );
}

function Uraian({ items, docCodeMap }: { items: Item[]; docCodeMap: Map<string, string> }) {
  const multi = items.length > 1; // satu langkah per baris: nomornya sudah ada di kolom No
  return (
    <>
      {items.map((i) => {
        const codes = (i.s.relatedDocIds ?? [])
          .map((id) => docCodeMap.get(id))
          .filter((c): c is string => !!c && hasText(c));
        return (
          <div key={i.s.id} style={{ whiteSpace: "pre-line" }}>
            {multi && <b>{i.n}. </b>}
            {i.s.controlPoint && <KontrolBadge />}
            {hasText(i.s.text) ? i.s.text : "—"}
            {codes.length > 0 && (
              <span style={{ display: "block", fontSize: "0.84em", color: "var(--color-muted)", marginTop: 2 }}>
                Form: {codes.join(", ")}
              </span>
            )}
          </div>
        );
      })}
    </>
  );
}

/** Label bagian di halaman Dasar SOP untuk tiap bidang formulir, dipakai menyorot bagian yang sedang diedit. */
const BASIS_LABEL: Partial<Record<keyof SopMeta, string>> = {
  purpose: "Tujuan",
  scope: "Ruang lingkup",
  legalBasis: "Dasar hukum / referensi",
  qualifications: "Pelaksana & kualifikasi",
  relations: "Keterkaitan antar unit / SOP",
  equipment: "Peralatan dan perlengkapan",
  warning: "Peringatan & pengendalian risiko",
};

/** Skala terkecil yang masih terbaca; di bawah lebar itu kertas digulir ke samping, bukan diperkecil lagi. */
const MIN_SCALE = 0.7;
const ZOOM_STEPS = [0.7, 0.85, 1, 1.2];

export default function DocumentPreview({ sop, onFix, ownerName = "", printedBy = "", syncPage = null, activeField = null }: {
  sop: Sop; onFix: (field: keyof SopMeta) => void; ownerName?: string; printedBy?: string;
  /** Halaman kertas yang diikuti saat pengguna mengedit: sampul (Identitas, Pengesahan) atau Dasar SOP. */
  syncPage?: "cover" | "basis" | null;
  /** Bidang formulir yang sedang difokus (id tanpa awalan "meta-"). */
  activeField?: string | null;
}) {
  const info = docInfo(sop);
  const { view, orient, pw, ph, fontPx, headH, cols } = info;
  const { show } = view;
  const q = cols.quality;
  const noteCol = q ? 7 : 4;
  const dens = DENSITY[view.density];
  const docCodeMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of sop.relatedDocs) map.set(d.id, hasText(d.code) ? d.code : d.name);
    return map;
  }, [sop.relatedDocs]);
  const font = FONTS[view.font];

  const colsTpl = [cols.no, cols.uraian, cols.lanesTotal, ...(q ?? []), ...(cols.note ? [cols.note] : [])].map((v) => `${v}px`).join(" ");
  const tableW = cols.tableW;

  const lopts = useMemo(() => ({ laneWidth: cols.lane, headerHeight: headH, compact: true, labeled: true, labelFontSize: 10, nodeWidth: Math.max(40, Math.min(112, cols.lane - 24)), minRowHeight: dens.minRow }), [cols.lane, headH, dens.minRow]);
  const base = useMemo(() => layout(sop, lopts), [sop, lopts]);
  const [rowHeights, setRowHeights] = useState<number[]>([]);
  const lay = useMemo(() => layout(sop, { ...lopts, rowHeights }), [sop, lopts, rowHeights]);

  const rowItems = useMemo(() => {
    const rs: Item[][] = base.rows.map(() => []);
    sop.steps.forEach((s, i) => rs[base.nodes[s.id].row].push({ s, n: i + 1 }));
    return rs;
  }, [sop, base]);

  /* Tinggi baris = tinggi teks terpanjang di baris itu (diukur), supaya simbol flowchart dan teks tabel tetap sejajar.
     Diukur ulang bila pengaturan yang memengaruhi teks berubah (huruf, ukuran, kerapatan, kolom). */
  const measureRef = useRef<HTMLDivElement>(null);
  const measure = useCallback(() => {
    const el = measureRef.current;
    if (!el) return;
    const hs = Array.from(el.children).map((c) => Math.ceil((c as HTMLElement).offsetHeight));
    setRowHeights((prev) => (prev.length === hs.length && prev.every((v, i) => v === hs[i]) ? prev : hs));
  }, []);
  const sig = `${colsTpl}|${fontPx}|${view.font}|${view.density}`;
  useLayoutEffect(measure, [measure, rowItems, sig]);
  useEffect(() => {
    document.fonts?.ready.then(measure);
  }, [measure, rowItems, sig]);

  /* Legenda hanya tampil di halaman terakhir, jadi ruangnya dicadangkan di sana saja. Bila baris terakhir tidak muat
     bersama legenda, legenda dicadangkan di semua halaman supaya baris itu pindah ke halaman berikutnya. */
  const availFull = ph - PAD * 2 - 28 - (show.header ? RUN_H : 0) - PROC_TITLE_H;
  const pag = useMemo(() => paginateWithLegend(lay.rows.map((r) => r.height), availFull, headH, LEGEND_H), [lay, availFull, headH]);
  const sections = useMemo(() => basisSections(sop, show.hideEmptyRows), [sop, show.hideEmptyRows]);
  const basisPresent = hasBasisContent(sop);
  const procNumber = basisPresent ? sections.length + 1 : 1;
  const procedureStartPage = 2 + Number(basisPresent);
  const printDate = new Date().toLocaleString("id-ID");
  const total = 1 + Number(basisPresent) + pag.pages.length;
  const hasMissingIdentity = [sop.meta.organization, sop.meta.unit, sop.meta.title, sop.meta.effectiveAt, sop.meta.reviewAt].some((value) => !hasText(value));
  const wide = orient === "landscape";
  const cover = PAGE.portrait;
  const ctxFor = (page: number, w: number, h: number): PageCtx => ({ sop, pw: w, ph: h, page, total, printedBy, printDate });
  const widest = Math.max(cover.w, pw);

  const [hintGone, setHintGone] = useState(false);
  useEffect(() => {
    try { setHintGone(localStorage.getItem("sop-hint-dashed") === "1"); } catch { /* penyimpanan tidak tersedia */ }
  }, []);
  const dismissHint = () => {
    setHintGone(true);
    try { localStorage.setItem("sop-hint-dashed", "1"); } catch { /* abaikan */ }
  };
  const wrapRef = useRef<HTMLDivElement>(null);
  const docRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);
  const [zoom, setZoom] = useState<number | "fit">("fit");
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFit(Math.max(MIN_SCALE, Math.min(1, (el.clientWidth - 2) / widest))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [widest]);
  const scale = zoom === "fit" ? fit : zoom;
  const stepZoom = (dir: -1 | 1) => {
    const cur = scale;
    const next = dir > 0 ? ZOOM_STEPS.find((z) => z > cur + 0.005) : [...ZOOM_STEPS].reverse().find((z) => z < cur - 0.005);
    if (next) setZoom(next);
  };

  /* Sorot bagian Dasar SOP yang sedang diedit */
  const activeLabel = activeField ? BASIS_LABEL[activeField as keyof SopMeta] : undefined;
  useEffect(() => {
    const rows = docRef.current?.querySelectorAll<HTMLElement>(".sop-basis-row") ?? [];
    rows.forEach((row) => {
      const label = row.children[1]?.textContent?.trim().toLowerCase();
      if (syncPage === "basis" && activeLabel && label === activeLabel.toLowerCase()) row.setAttribute("data-active", "");
      else row.removeAttribute("data-active");
    });
  }, [syncPage, activeLabel, sections]);

  /* Gulir kertas ke halaman (dan bagian) yang sedang diedit. Hanya bila pratinjau berada di panel yang bisa digulir sendiri. */
  useEffect(() => {
    if (!syncPage) return;
    const doc = docRef.current;
    if (!doc) return;
    const page = doc.querySelectorAll<HTMLElement>(":scope > .sop-page")[syncPage === "basis" && basisPresent ? 1 : 0];
    if (!page) return;
    const target = doc.querySelector<HTMLElement>(".sop-basis-row[data-active]") ?? page;
    let sc: HTMLElement | null = doc.parentElement?.parentElement ?? null;
    while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
    if (!sc || sc === document.body || sc === document.documentElement) return;
    const top = target.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 56;
    sc.scrollTo({ top: Math.max(0, top), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncPage, activeLabel]);

  const cell = (col: number, row: number, content: ReactNode, key: string) => (
    <div key={key} className="sop-cell" style={{ gridColumn: col, gridRow: row }}>{content}</div>
  );
  const head = (col: number): CSSProperties => ({ gridColumn: col, gridRow: 1 });
  const center: CSSProperties = { display: "flex", alignItems: "center", justifyContent: "center" };

  const rootStyle = {
    fontFamily: font.body,
    fontSize: fontPx,
    lineHeight: 1.36,
    "--doc-heading": font.heading,
    "--cp": `${dens.cellPad}px`,
    "--doc-line": "#9aa3b5",
  } as CSSProperties;

  return (
    <div style={rootStyle}>
      <style>
        {wide
          ? `@page { size: A4 landscape; margin: 0; } @page sop-portrait { size: A4 portrait; margin: 0; }`
          : `@page { size: A4 portrait; margin: 0; }`}
      </style>
      {hasMissingIdentity && !hintGone && (
        <p className="no-print flex items-start justify-between gap-3 rounded-lg bg-head px-3 py-2 text-sm text-ink" style={{ maxWidth: widest, margin: "0 auto 12px" }}>
          <span>Penanda bergaris putus adalah pengingat isian dan tidak ikut dicetak.</span>
          <button type="button" className="btn btn-quiet min-h-0 shrink-0 p-0" onClick={dismissHint}>Mengerti</button>
        </p>
      )}

      {/* pengukur tak terlihat: struktur kolom sama dengan tabel asli */}
      <div ref={measureRef} aria-hidden className="no-print" style={{ position: "absolute", left: -99999, top: 0, width: tableW, visibility: "hidden" }}>
        {rowItems.map((items, r) => (
          <div key={r} style={{ display: "grid", gridTemplateColumns: colsTpl, alignItems: "start" }}>
            <div className="sop-cell">{items.map((i) => i.n).join(", ")}</div>
            <div className="sop-cell"><Uraian items={items} docCodeMap={docCodeMap} /></div>
            <div />
            {q && (
              <>
                <div className="sop-cell"><Lines items={items} field="completeness" /></div>
                <div className="sop-cell"><Lines items={items} field="duration" /></div>
                <div className="sop-cell"><Lines items={items} field="output" /></div>
              </>
            )}
            {cols.note > 0 && <div className="sop-cell"><Lines items={items} field="note" /></div>}
          </div>
        ))}
      </div>

      <div className={`no-print mb-2 flex${syncPage ? " sticky top-0 z-10" : ""} flex-wrap items-center justify-end gap-1.5 rounded-lg bg-head/95 py-1`} role="group" aria-label="Zoom kertas">
        <button type="button" className="btn btn-icon" aria-label="Perkecil kertas" title="Perkecil" disabled={scale <= ZOOM_STEPS[0] + 0.005} onClick={() => stepZoom(-1)}>−</button>
        <span className="min-w-[4.5rem] text-center text-xs text-muted" aria-live="polite">{Math.round(scale * 100)}%{zoom === "fit" ? " · pas" : ""}</span>
        <button type="button" className="btn btn-icon" aria-label="Perbesar kertas" title="Perbesar" disabled={scale >= ZOOM_STEPS[ZOOM_STEPS.length - 1] - 0.005} onClick={() => stepZoom(1)}>+</button>
        <button type="button" className="btn" disabled={zoom === "fit"} onClick={() => setZoom("fit")}>Pas lebar</button>
      </div>

      <div ref={wrapRef} className="sop-wrap" style={{ overflowX: "auto", overflowY: "hidden" }}>
        <div ref={docRef} className="sop-doc" data-wide={wide || undefined} style={{ zoom: scale }}>
          <CoverPage ctx={ctxFor(1, cover.w, cover.h)} showKop={show.kop} showIdentity={show.identity} showSignature={show.signature} hideEmpty={show.hideEmptyRows} onFix={onFix} ownerName={ownerName} />
          {basisPresent && <BasisPage ctx={ctxFor(2, cover.w, cover.h)} sections={sections} />}

          {pag.pages.map((pg, pi) => {
            const idx = Array.from({ length: pg.end - pg.start }, (_, k) => pg.start + k);
            const last = pi === pag.pages.length - 1;
            const pageNumber = procedureStartPage + pi;
            return (
              <section key={pi} className="sop-page" data-wide={wide || undefined} aria-label={`Halaman ${pageNumber} dari ${total}`} style={{ width: pw, height: ph, padding: PAD }}>
                <StatusMark sop={sop} />
                <div className="sop-page-body" style={{ flex: 1, minHeight: 0 }}>
                {show.header && <RunHead sop={sop} />}
                <ProcedureTitle sop={sop} number={procNumber} cont={pi > 0} />
                <div style={{ display: "grid", gridTemplateColumns: colsTpl, gridTemplateRows: `${headH}px ${idx.map((r) => `${lay.rows[r].height}px`).join(" ")}`, width: tableW, borderTop: "1px solid var(--doc-line)", borderLeft: "1px solid var(--doc-line)" }}>
                  <div className="sop-cell sop-head" style={head(1)}>No</div>
                  <div className="sop-cell sop-head" style={head(2)}>Uraian kegiatan</div>
                  <div style={{ gridColumn: 3, gridRow: `1 / span ${idx.length + 1}` }}>
                    <FlowchartSvg layout={lay} steps={sop.steps} mode="label" mono gridColor="#9aa3b5" rows={[pg.start, pg.end]} groupLabel="Pelaksana" rowLines fontSize={10} ariaLabel={`Flowchart halaman ${pageNumber}`} />
                  </div>
                  {q && (
                    <div className="sop-cell sop-head" style={{ gridColumn: "4 / span 3", gridRow: 1, padding: 0, display: "grid", gridTemplateRows: `${headH / 2}px 1fr`, alignItems: "stretch" }}>
                      <div style={{ ...center, borderBottom: "1px solid var(--doc-line)" }}>Mutu baku</div>
                      <div style={{ display: "grid", gridTemplateColumns: `${q[0]}px ${q[1]}px ${q[2] - 1}px` }}>
                        <div style={{ ...center, borderRight: "1px solid var(--doc-line)" }}>Kelengkapan</div>
                        <div style={{ ...center, borderRight: "1px solid var(--doc-line)" }}>Waktu</div>
                        <div style={center}>Output</div>
                      </div>
                    </div>
                  )}
                  {cols.note > 0 && <div className="sop-cell sop-head" style={head(noteCol)}>Keterangan</div>}

                  {idx.map((r, k) => {
                    const items = rowItems[r];
                    const row = k + 2;
                    return [
                      cell(1, row, items.map((i) => i.n).join(", "), `no${r}`),
                      cell(2, row, <Uraian items={items} docCodeMap={docCodeMap} />, `ur${r}`),
                      ...(q
                        ? [
                            cell(4, row, <Lines items={items} field="completeness" />, `kl${r}`),
                            cell(5, row, <Lines items={items} field="duration" />, `wk${r}`),
                            cell(6, row, <Lines items={items} field="output" />, `ou${r}`),
                          ]
                        : []),
                      ...(cols.note > 0 ? [cell(noteCol, row, <Lines items={items} field="note" />, `kt${r}`)] : []),
                    ];
                  })}
                </div>
                {last && <Legend steps={sop.steps} hasLoop={lay.edges.some((e) => e.back)} />}
                </div>
                <PageFooter sop={sop} page={pageNumber} total={total} printedBy={printedBy} printDate={printDate} />
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
