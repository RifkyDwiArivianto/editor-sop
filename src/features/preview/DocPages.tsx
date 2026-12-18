"use client";

import { needsReviewer } from "@/domain/accounts";
import type { CSSProperties, ReactNode } from "react";
import { PAD, RUN_H } from "@/domain/docView";
import { FORM_LABEL, copyStatus, establishedDate, toBlock, type Block, type TextMode } from "@/domain/docText";
import type { Sop, SopMeta, Step } from "@/domain/sop";
import { formatDate } from "@/lib/format";

/* Halaman dokumen bergaya SOP resmi siap audit (standar ISO 9001 & tata kelola instansi). */

export const hasText = (v?: string) => !!v && v.trim() !== "";

const INK = "var(--color-ink)";
export const RULE = "#8f9bb3";
const SOFT = "#d5dce8";
const HEAD_BG = "#eef2f8";
const MUTED = "#4a5568";

export interface PageCtx {
  sop: Sop;
  pw: number;
  ph: number;
  page: number;
  total: number;
  printedBy: string;
  printDate: string;
}

export const STATUS_DOC: Record<Sop["status"], string> = {
  draft: "DRAF",
  review: "DITINJAU",
  approved: "DISETUJUI",
  published: "TERKENDALI / BERLAKU",
  obsolete: "TIDAK BERLAKU",
};

const sectionHeaderStyle: CSSProperties = {
  fontSize: "0.82em",
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: INK,
  background: HEAD_BG,
  borderLeft: `3px solid ${INK}`,
  padding: "4px 8px",
  marginTop: 18,
};

const th: CSSProperties = {
  background: HEAD_BG,
  border: `1px solid ${RULE}`,
  padding: "5px 8px",
  textAlign: "left",
  fontSize: "0.86em",
  fontWeight: 700,
  color: INK,
};

const td: CSSProperties = {
  border: `1px solid ${RULE}`,
  padding: "5px 8px",
  verticalAlign: "top",
  overflowWrap: "anywhere",
};

const table: CSSProperties = {
  width: "100%",
  borderCollapse: "collapse",
  marginTop: 6,
};

/** Header kop terkendali untuk halaman lanjutan (Halaman 2 dst.) */
export function RunHead({ sop }: { sop: Sop }) {
  const docNo = sop.meta.number || "NO. DOKUMEN BELUM DIISI";
  const ver = hasText(sop.meta.version) ? `Rev. ${sop.meta.version}` : "Rev. 00";
  const eff = hasText(sop.meta.effectiveAt) ? formatDate(sop.meta.effectiveAt) : "–";

  return (
    <div
      style={{
        height: RUN_H,
        boxSizing: "border-box",
        display: "grid",
        gridTemplateColumns: "1fr auto",
        alignItems: "center",
        borderBottom: `1.5px solid ${INK}`,
        paddingBottom: 4,
        gap: 12,
        fontSize: "0.78em",
        color: INK,
      }}
    >
      <div style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        <strong style={{ textTransform: "uppercase" }}>{sop.meta.organization || "STANDAR OPERASIONAL PROSEDUR"}</strong>
        {hasText(sop.meta.title) && <span style={{ color: MUTED }}> — {sop.meta.title}</span>}
      </div>
      <div style={{ whiteSpace: "nowrap", fontWeight: 600, color: MUTED }}>
        {docNo} · {ver} · Efektif: {eff}
      </div>
    </div>
  );
}

export function PageFooter({ sop, page, total, printedBy, printDate }: Pick<PageCtx, "sop" | "page" | "total" | "printedBy" | "printDate">) {
  const controlled = sop.status === "published";
  return (
    <div
      className="sop-page-footer"
      style={{
        marginTop: 8,
        flexShrink: 0,
        borderTop: `1px solid ${SOFT}`,
        paddingTop: 5,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 12,
        fontSize: "0.75em",
        color: MUTED,
      }}
    >
      <span>
        {controlled
          ? "DOKUMEN TERKENDALI — Dilarang menggandakan tanpa izin Pengendali Dokumen"
          : sop.status === "obsolete"
            ? "DOKUMEN KEDALUWARSA / TIDAK BERLAKU — Hanya untuk arsip historis"
            : "SALINAN DRAF — Tidak sah digunakan sebagai acuan operasional"}
        <span className="print-only"> · Dicetak: {printedBy || "Sistem"} ({printDate})</span>
      </span>
      <span style={{ fontWeight: 700, color: INK, whiteSpace: "nowrap" }}>
        Halaman {page} dari {total}
      </span>
    </div>
  );
}

export function StatusMark({ sop }: { sop: Sop }) {
  if (sop.status === "published") return null;
  const label = sop.status === "obsolete" ? "TIDAK BERLAKU" : "DRAF · TIDAK TERKENDALI";
  return (
    <div
      className="print-only"
      aria-hidden
      style={{
        position: "absolute",
        left: "50%",
        top: "50%",
        transform: "translate(-50%, -50%) rotate(-32deg)",
        zIndex: 2,
        color: sop.status === "obsolete" ? "#991b1b" : "#b45309",
        opacity: 0.11,
        fontSize: "3em",
        fontWeight: 800,
        letterSpacing: "0.08em",
        whiteSpace: "nowrap",
        pointerEvents: "none",
      }}
    >
      {label}
    </div>
  );
}

const WARN = (
  <svg width="13" height="13" viewBox="0 0 18 18" aria-hidden="true">
    <path d="M9 1.8l8 14H1z" fill="currentColor" />
    <path d="M9 7v4M9 13v.01" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

/** Penanda isian wajib yang masih kosong. Hanya tampil di layar; tidak ikut tercetak. */
function Missing({ field, label, onFix }: { field: keyof SopMeta; label: string; onFix: (f: keyof SopMeta) => void }) {
  return (
    <button type="button" className="sop-miss no-print" onClick={() => onFix(field)}>
      {WARN}
      {label}
    </button>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <div style={sectionHeaderStyle}>{children}</div>;
}

/* ---------- halaman 1: lembar sampul & kendali dokumen ---------- */

type Pair = { k: string; v: string; req?: keyof SopMeta };

export function CoverPage({
  ctx,
  showKop,
  showIdentity,
  showSignature,
  hideEmpty,
  onFix,
  ownerName,
}: {
  ctx: PageCtx;
  showKop: boolean;
  showIdentity: boolean;
  showSignature: boolean;
  hideEmpty: boolean;
  onFix: (f: keyof SopMeta) => void;
  ownerName: string;
}) {
  const { sop, pw, ph } = ctx;
  const m = sop.meta;
  const published = sop.status === "published";
  const owner = sop.approval.owner?.name || m.preparedByName || ownerName;

  const left: Pair[] = [
    { k: "Nomor Dokumen", v: m.number, req: "number" },
    { k: "Versi / Revisi", v: hasText(m.version) ? `Versi ${m.version}` : "" },
    { k: "Unit Kerja Pemilik", v: m.unit, req: "unit" },
    { k: "Penyusun / Pemilik", v: owner },
    { k: "Status Dokumen", v: STATUS_DOC[sop.status] },
    { k: "Klasifikasi", v: m.classification.toUpperCase() },
  ];

  const right: Pair[] = [
    { k: "Tanggal Pembuatan", v: formatDate(m.createdAt) },
    { k: "Tanggal Ditetapkan", v: formatDate(establishedDate(sop.approval.approvedStamp?.at, published, sop.revisions.map((r) => r.date))) },
    { k: "Tanggal Berlaku Efektif", v: formatDate(m.effectiveAt), req: "effectiveAt" },
    { k: "Tanggal Revisi Terakhir", v: formatDate(m.revisedAt) },
    { k: "Jadwal Tinjau Ulang", v: formatDate(m.reviewAt), req: "reviewAt" },
    { k: "Jumlah Halaman", v: `${ctx.total} halaman` },
  ];

  const rowsN = Math.max(left.length, right.length);
  const val = (p?: Pair) =>
    !p ? null : hasText(p.v) ? p.v : p.req ? (
      <>
        <Missing field={p.req} label="Wajib diisi" onFix={onFix} />
        <span className="print-only">–</span>
      </>
    ) : (
      "–"
    );

  const revisions = sop.revisions.filter((r) => [r.version, r.date, r.description, r.sections, r.createdBy, r.approvedBy].some(hasText));
  const showSections = revisions.some((r) => hasText(r.sections));
  const showApprovedBy = revisions.some((r) => hasText(r.approvedBy));
  const distribution = sop.distribution.filter((d) => hasText(d.unit));

  const badgeColor = published ? "#166534" : sop.status === "obsolete" ? "#991b1b" : "#92400e";
  const badgeBg = published ? "#dcfce7" : sop.status === "obsolete" ? "#fee2e2" : "#fef3c7";

  return (
    <section className="sop-page" aria-label={`Halaman 1 dari ${ctx.total}`} style={{ width: pw, minHeight: ph, padding: PAD }}>
      <StatusMark sop={sop} />
      <div className="sop-page-body" style={{ flex: 1, minHeight: 0 }}>

      {/* KOP SURAT & HEADER KENDALI RESMI */}
      {showKop ? (
        <table style={{ width: "100%", borderCollapse: "collapse", border: `1.5px solid ${INK}` }}>
          <tbody>
            <tr>
              <td
                style={{
                  width: 68,
                  textAlign: "center",
                  verticalAlign: "middle",
                  borderRight: `1px solid ${RULE}`,
                  padding: "8px",
                }}
              >
                {m.logo ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={m.logo} alt="" style={{ width: 48, height: 48, objectFit: "contain", display: "inline-block" }} />
                ) : (
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      margin: "0 auto",
                      border: `1.5px solid ${INK}`,
                      display: "grid",
                      placeItems: "center",
                      fontWeight: 800,
                      fontSize: "0.95em",
                      letterSpacing: "0.05em",
                    }}
                  >
                    SOP
                  </div>
                )}
              </td>
              <td style={{ padding: "8px 12px", verticalAlign: "middle", borderRight: `1px solid ${RULE}` }}>
                <div style={{ fontSize: "1.12em", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.03em", lineHeight: 1.25 }}>
                  {hasText(m.organization) ? m.organization : <Missing field="organization" label="Nama instansi / usaha belum diisi" onFix={onFix} />}
                </div>
                <div style={{ fontWeight: 600, fontSize: "0.92em", marginTop: 2 }}>
                  {hasText(m.unit) ? m.unit : <Missing field="unit" label="Unit kerja / departemen belum diisi" onFix={onFix} />}
                </div>
                {hasText(m.address) && (
                  <div style={{ fontSize: "0.78em", color: MUTED, marginTop: 3 }}>
                    {/* tiap bagian (alamat, telepon, email) tidak dipecah di tengah; baris baru hanya di antar-bagian */}
                    {m.address.split(/\s*·\s*/).filter(hasText).map((part, i, all) => (
                      <span key={i} style={{ display: "inline-block", maxWidth: "100%" }}>
                        {part}
                        {i < all.length - 1 ? " ·\u00A0" : ""}
                      </span>
                    ))}
                  </div>
                )}
              </td>
              <td style={{ width: 175, padding: 0, verticalAlign: "top", fontSize: "0.8em" }}>
                <div style={{ padding: "4px 8px", borderBottom: `1px solid ${RULE}`, background: HEAD_BG, fontWeight: 700, textAlign: "center", letterSpacing: "0.06em" }}>
                  STANDAR OPERASIONAL PROSEDUR
                </div>
                <div style={{ padding: "4px 8px", borderBottom: `1px solid ${SOFT}`, display: "flex", justifyContent: "space-between", gap: 6 }}>
                  <span style={{ color: MUTED }}>No. Dok:</span>
                  <strong>{m.number || "–"}</strong>
                </div>
                <div style={{ padding: "4px 8px", borderBottom: `1px solid ${SOFT}`, display: "flex", justifyContent: "space-between", gap: 6 }}>
                  <span style={{ color: MUTED }}>Revisi:</span>
                  <strong>{m.version || "00"}</strong>
                </div>
                <div style={{ padding: "4px 8px", display: "flex", justifyContent: "space-between", gap: 6 }}>
                  <span style={{ color: MUTED }}>Halaman:</span>
                  <strong>1 dari {ctx.total}</strong>
                </div>
              </td>
            </tr>
            <tr>
              <td colSpan={3} style={{ borderTop: `1.5px solid ${INK}`, padding: "12px 14px", background: "#fafbfd" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                  <div>
                    <div style={{ fontSize: "0.72em", fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", color: MUTED }}>
                      JUDUL PROSEDUR
                    </div>
                    <div style={{ fontFamily: "var(--doc-heading)", fontSize: "1.48em", lineHeight: 1.25, fontWeight: 700, color: INK, marginTop: 2 }}>
                      {hasText(m.title) ? m.title : <Missing field="title" label="Judul SOP belum diisi" onFix={onFix} />}
                    </div>
                  </div>
                  <div
                    style={{
                      flex: "none",
                      padding: "4px 10px",
                      border: `1.5px solid ${badgeColor}`,
                      color: badgeColor,
                      background: badgeBg,
                      fontSize: "0.74em",
                      fontWeight: 800,
                      letterSpacing: "0.08em",
                      textTransform: "uppercase",
                      borderRadius: 3,
                    }}
                  >
                    {STATUS_DOC[sop.status]}
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      ) : (
        <div style={{ borderBottom: `2px solid ${INK}`, paddingBottom: 10, marginTop: 8 }}>
          <div style={{ fontSize: "0.76em", letterSpacing: "0.2em", textTransform: "uppercase", color: MUTED }}>STANDAR OPERASIONAL PROSEDUR</div>
          <div style={{ fontFamily: "var(--doc-heading)", fontSize: "1.7em", lineHeight: 1.25, fontWeight: 700, color: INK, marginTop: 4 }}>
            {hasText(m.title) ? m.title : <Missing field="title" label="Judul SOP belum diisi" onFix={onFix} />}
          </div>
        </div>
      )}

      {/* TABEL IDENTITAS & KENDALI DOKUMEN */}
      {showIdentity && (
        <>
          <SectionTitle>Identitas &amp; Kendali Dokumen</SectionTitle>
          <table style={table}>
            <tbody>
              {Array.from({ length: rowsN }, (_, i) => {
                const a = left[i];
                const b = right[i];
                if (hideEmpty && a && !hasText(a.v) && !a.req && b && !hasText(b.v) && !b.req) return null;
                return (
                  <tr key={i}>
                    <td style={{ ...td, width: 145, background: "#fafbfd", color: MUTED, fontSize: "0.86em" }}>{a?.k}</td>
                    <td style={{ ...td, fontWeight: 600 }}>{val(a)}</td>
                    <td style={{ ...td, width: 155, background: "#fafbfd", color: MUTED, fontSize: "0.86em" }}>{b?.k}</td>
                    <td style={{ ...td, fontWeight: 600 }}>{val(b)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}

      {/* RIWAYAT PERUBAHAN / REVISI */}
      {revisions.length > 0 && (
        <>
          <SectionTitle>Riwayat Perubahan Dokumen</SectionTitle>
          <table style={table}>
            <thead>
              <tr>
                <th style={{ ...th, width: 56 }}>Versi</th>
                <th style={{ ...th, width: 112 }}>Tanggal</th>
                <th style={th}>Ringkasan Perubahan</th>
                {showSections && <th style={{ ...th, width: 110 }}>Bagian Diubah</th>}
                <th style={{ ...th, width: 130 }}>Penyusun</th>
                {showApprovedBy && <th style={{ ...th, width: 130 }}>Pengesah</th>}
              </tr>
            </thead>
            <tbody>
              {revisions.map((r, i) => (
                <tr key={i}>
                  <td style={{ ...td, fontWeight: 600 }}>{r.version}</td>
                  <td style={td}>{formatDate(r.date)}</td>
                  <td style={td}>{r.description}</td>
                  {showSections && <td style={td}>{r.sections || "–"}</td>}
                  <td style={td}>{r.createdBy}</td>
                  {showApprovedBy && <td style={td}>{r.approvedBy}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {/* DAFTAR DISTRIBUSI TERKENDALI */}
      {distribution.length > 0 && (
        <>
          <SectionTitle>Daftar Distribusi Salinan</SectionTitle>
          <table style={table}>
            <thead>
              <tr>
                <th style={{ ...th, width: 36 }}>No</th>
                <th style={th}>Unit Kerja / Jabatan Penerima</th>
                <th style={{ ...th, width: 115 }}>Media</th>
                <th style={{ ...th, width: 155 }}>Status Salinan</th>
              </tr>
            </thead>
            <tbody>
              {distribution.map((d, i) => (
                <tr key={i}>
                  <td style={{ ...td, textAlign: "center" }}>{i + 1}</td>
                  <td style={td}>{d.unit}</td>
                  <td style={td}>{FORM_LABEL[d.form]}</td>
                  <td style={td}>{copyStatus(published, d.form)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {showSignature && <Approvals sop={sop} />}
      </div>
      <PageFooter sop={sop} page={ctx.page} total={ctx.total} printedBy={ctx.printedBy} printDate={ctx.printDate} />
    </section>
  );
}

function Approvals({ sop }: { sop: Sop }) {
  const a = sop.approval;
  const m = sop.meta;

  const ownerPerson = a.owner?.name || m.preparedByName
    ? { name: a.owner?.name || m.preparedByName, title: a.owner?.title || m.preparedByTitle }
    : undefined;
  const approverPerson = a.approver?.name || m.approvedByName
    ? { name: a.approver?.name || m.approvedByName, title: a.approver?.title || m.approvedByTitle }
    : undefined;

  const formatStampDate = (iso?: string) => (hasText(iso) ? formatDate(iso!.slice(0, 10)) : "____ / ____ / ________");

  const boxes = [
    {
      role: "Disiapkan / Disusun Oleh",
      p: ownerPerson,
      stamp: a.submittedAt ? { at: a.submittedAt, recordId: undefined, signature: a.ownerSignature } : undefined,
      dateText: formatStampDate(a.submittedAt || m.createdAt),
    },
    {
      role: "Diperiksa / Diverifikasi Oleh",
      p: a.reviewer,
      stamp: a.reviewedStamp,
      dateText: formatStampDate(a.reviewedStamp?.at),
    },
    {
      role: "Disetujui / Disahkan Oleh",
      p: approverPerson,
      stamp: a.approvedStamp,
      dateText: formatStampDate(a.approvedStamp?.at),
    },
  ].filter((box) => box.role !== "Diperiksa / Diverifikasi Oleh" || !!a.reviewer || needsReviewer(a.owner?.accountId));

  return (
    <>
      <SectionTitle>Lembar Pengesahan</SectionTitle>
      <table style={{ ...table, breakInside: "avoid" }}>
        <thead>
          <tr>
            {boxes.map((b) => (
              <th key={b.role} style={{ ...th, width: `${100 / boxes.length}%`, textAlign: "center" }}>
                {b.role}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {boxes.map(({ role, p, stamp, dateText }) => (
              <td key={role} style={{ ...td, textAlign: "center", padding: "8px 10px" }}>
                <div style={{ fontSize: "0.84em", fontWeight: 600, color: MUTED, minHeight: "1.4em" }}>
                  {p?.title || "Jabatan"}
                </div>
                <div
                  style={{
                    height: 60,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    fontSize: "0.72em",
                    color: "#166534",
                    paddingBottom: 4,
                  }}
                >
                  {stamp?.signature ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={stamp.signature} alt={`Tanda tangan ${p?.name ?? ""}`.trim()} style={{ maxHeight: 54, maxWidth: "88%", objectFit: "contain", display: "block" }} />
                  ) : stamp ? (
                    <span style={{ border: "1px solid #86efac", background: "#f0fdf4", padding: "2px 6px", borderRadius: 3 }}>
                      Terverifikasi Elektronik{stamp.recordId ? ` · ${stamp.recordId}` : ""}
                    </span>
                  ) : null}
                </div>
                <div style={{ borderTop: `1px solid ${INK}`, width: "80%", margin: "0 auto", paddingTop: 4, fontWeight: 700, minHeight: "1.4em" }}>
                  {p?.name || "______________________"}
                </div>
                <div style={{ fontSize: "0.78em", color: MUTED, marginTop: 3 }}>Tanggal: {dateText}</div>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <div style={{ fontSize: "0.76em", color: MUTED, marginTop: 6, lineHeight: 1.4 }}>
        <strong>Catatan Pengendalian:</strong> Dokumen SOP ini sah dan berlaku apabila telah disetujui sesuai matriks kewenangan. Salinan cetak tanpa stempel kendali berstatus <em>Tidak Terkendali</em>.
      </div>
    </>
  );
}

/* ---------- halaman 2: ketentuan umum & dasar prosedur ---------- */

function renderBlock(b: Block | null): ReactNode {
  if (!b) return null;
  const list: CSSProperties = { margin: 0, paddingLeft: 18 };
  switch (b.kind) {
    case "para":
      return <div style={{ whiteSpace: "pre-line" }}>{b.text}</div>;
    case "numbered":
      return <ol style={list}>{b.items.map((t, i) => <li key={i}>{t}</li>)}</ol>;
    case "bullets":
      return <ul style={{ ...list, listStyle: "disc" }}>{b.items.map((t, i) => <li key={i}>{t}</li>)}</ul>;
    case "groups":
      return (
        <div style={{ display: "grid", gap: 4 }}>
          {b.groups.map((g, i) => (
            <div key={i}>
              {g.title && <div style={{ fontWeight: 700 }}>{g.title}</div>}
              <ul style={{ ...list, listStyle: "disc" }}>{g.items.map((t, j) => <li key={j}>{t}</li>)}</ul>
            </div>
          ))}
        </div>
      );
  }
}

export interface BasisSection {
  label: string;
  body: ReactNode | null;
}

export function basisSections(sop: Sop, hideEmpty: boolean): BasisSection[] {
  const m = sop.meta;
  const t = (v: string, mode: TextMode) => renderBlock(toBlock(v, mode));
  const defs = sop.definitions.filter((d) => hasText(d.term) || hasText(d.meaning));
  const recs = m.recordingRecords.filter((r) => [r.name, r.responsible, r.location, r.retention].some(hasText));
  const docs = sop.relatedDocs.filter((d) => hasText(d.name) || hasText(d.code));
  const actorsList = sop.actors.filter((a) => hasText(a.name));

  // Urutan disusun mengikuti struktur baku SOP audit ISO 9001
  const all: BasisSection[] = [
    { label: "Tujuan", body: t(m.purpose, "paragraph") },
    { label: "Ruang lingkup", body: t(m.scope, "paragraph") },
    {
      label: "Definisi dan singkatan",
      body: defs.length ? (
        <table style={{ ...table, marginTop: 0 }}>
          <thead>
            <tr>
              <th style={{ ...th, width: 150 }}>Istilah / Singkatan</th>
              <th style={th}>Pengertian</th>
            </tr>
          </thead>
          <tbody>
            {defs.map((d, i) => (
              <tr key={i}>
                <td style={{ ...td, fontWeight: 600 }}>{d.term}</td>
                <td style={td}>{d.meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null,
    },
    { label: "Dasar hukum / referensi", body: t(m.legalBasis, "numbered") },
    {
      label: "Pelaksana & kualifikasi",
      body:
        renderBlock(toBlock(m.qualifications, "groups")) ??
        (actorsList.length > 0 ? (
          <ul style={{ margin: 0, paddingLeft: 18, listStyle: "disc" }}>
            {actorsList.map((a) => (
              <li key={a.id}>{a.name}</li>
            ))}
          </ul>
        ) : null),
    },
    { label: "Keterkaitan antar unit / SOP", body: t(m.relations, "lines") },
    { label: "Peralatan dan perlengkapan", body: t(m.equipment, "paragraph") },
    {
      label: "Peringatan & pengendalian risiko",
      body: toBlock(m.warning, "bullets") ? (
        <div style={{ background: "#fffbeb", borderLeft: "3px solid #b45309", padding: "6px 10px" }}>
          {t(m.warning, "bullets")}
        </div>
      ) : null,
    },
    {
      label: "Pencatatan & rekaman audit",
      body: recs.length ? (
        <table style={{ ...table, marginTop: 0 }}>
          <thead>
            <tr>
              {["Nama Rekaman / Log", "Penanggung Jawab", "Lokasi Simpan", "Masa Simpan"].map((h) => (
                <th key={h} style={th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {recs.map((r) => (
              <tr key={r.id}>
                {[r.name, r.responsible, r.location, r.retention].map((v, i) => (
                  <td key={i} style={td}>
                    {v || "–"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null,
    },
    {
      label: "Dokumen & formulir terkait",
      body: docs.length ? (
        <table style={{ ...table, marginTop: 0 }}>
          <thead>
            <tr>
              <th style={{ ...th, width: 120 }}>Kode Dokumen</th>
              <th style={th}>Nama Formulir / Dokumen Acuan</th>
            </tr>
          </thead>
          <tbody>
            {docs.map((d) => (
              <tr key={d.id}>
                <td style={{ ...td, fontWeight: 600 }}>{d.code || "–"}</td>
                <td style={td}>{d.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null,
    },
  ];

  return hideEmpty ? all.filter((s) => s.body) : all;
}

export function BasisPage({ ctx, sections }: { ctx: PageCtx; sections: BasisSection[] }) {
  const { sop, pw, ph } = ctx;
  return (
    <section className="sop-page sop-basis-page" aria-label={`Halaman ${ctx.page} dari ${ctx.total}`} style={{ width: pw, minHeight: ph, padding: PAD }}>
      <StatusMark sop={sop} />
      <div className="sop-page-body" style={{ flex: 1, minHeight: 0 }}>
        <RunHead sop={sop} />
        <div className="sop-basis-list" style={{ marginTop: 12 }}>
          {sections.map((s, i) => (
            <div
              key={s.label}
              className="sop-basis-row"
              style={{
                display: "grid",
                gridTemplateColumns: "28px 165px 1fr",
                padding: "8px 0",
                borderTop: i ? `1px solid ${SOFT}` : undefined,
                breakInside: "avoid",
              }}
            >
              <div style={{ fontWeight: 700, color: INK }}>{i + 1}.</div>
              <div style={{ fontWeight: 700, paddingRight: 10, textTransform: "uppercase", fontSize: "0.86em", letterSpacing: "0.03em", lineHeight: 1.45 }}>{s.label}</div>
              <div style={{ minWidth: 0 }}>{s.body ?? <span style={{ color: MUTED }}>–</span>}</div>
            </div>
          ))}
        </div>
      </div>
      <PageFooter sop={sop} page={ctx.page} total={ctx.total} printedBy={ctx.printedBy} printDate={ctx.printDate} />
    </section>
  );
}

/* ---------- halaman prosedur ---------- */

export const PROC_TITLE_H = 34;
export const LEGEND_H = 30;

export function ProcedureTitle({ sop, number, cont }: { sop: Sop; number: number; cont: boolean }) {
  return (
    <div
      style={{
        height: PROC_TITLE_H,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "space-between",
        borderBottom: `1.5px solid ${INK}`,
        paddingBottom: 5,
        boxSizing: "border-box",
      }}
    >
      <div style={{ fontSize: "1.08em", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>
        {number}. Uraian Prosedur &amp; Diagram Alir{cont ? " (Lanjutan)" : ""}
      </div>
      <div style={{ fontSize: "0.8em", fontWeight: 600, color: MUTED }}>
        {[sop.meta.number, sop.meta.title].filter(hasText).join(" · ")}
      </div>
    </div>
  );
}

export function Legend({ steps, hasLoop = false }: { steps: Step[]; hasLoop?: boolean }) {
  const has = (t: Step["type"]) => steps.some((s) => s.type === t);
  const item = (shape: ReactNode, label: string) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
      {shape}
      {label}
    </span>
  );
  const box: CSSProperties = { display: "inline-block", width: 22, height: 11, border: `1px solid ${INK}`, background: "#fff" };
  return (
    <div style={{ height: LEGEND_H, display: "flex", alignItems: "center", gap: 16, fontSize: "0.78em", color: MUTED, flexWrap: "wrap" }}>
      {item(<span style={{ ...box, borderRadius: 6, background: "#e8edf7" }} />, "Mulai / Selesai")}
      {item(<span style={box} />, "Proses / Aktivitas")}
      {has("decision") && item(<span style={{ ...box, width: 13, height: 13, transform: "rotate(45deg) scale(0.8)" }} />, "Keputusan (Ya/Tidak)")}
      {has("document") && item(<span style={box} />, "Dokumen / Formulir")}
      {hasLoop && item(<span style={{ display: "inline-block", width: 22, borderTop: `1.5px dashed ${INK}` }} />, "Kembali ke langkah sebelumnya")}
      {steps.some((s) => s.controlPoint) && item(<KontrolBadge />, "Titik Kendali Mutu (Wajib Verifikasi Audit)")}
    </div>
  );
}

export function KontrolBadge() {
  return (
    <b
      style={{
        background: INK,
        color: "#fff",
        fontSize: "0.72em",
        letterSpacing: "0.05em",
        padding: "1px 5px",
        borderRadius: 2,
        marginRight: 4,
      }}
    >
      KONTROL
    </b>
  );
}