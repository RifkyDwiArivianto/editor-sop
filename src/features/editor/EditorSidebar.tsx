"use client";

import { needsReviewer } from "@/domain/accounts";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import Link from "next/link";
import { docInfo } from "@/domain/docView";
import { DOC_STATUS_LABEL, type Sop } from "@/domain/sop";
import type { Issue } from "@/domain/validate";
import { cx } from "@/lib/files";
import { tidyAuditDetail, type AuditEntry } from "@/domain/audit";
import { APPROVAL_STAGES, initialsOf, type DocRecord, type UiPrefs } from "@/store/workspace";
import { BrandMark } from "../home/SiteHeader";
import {
  IconChevron,
  IconClock,
  IconCollapseLeft,
  IconComment,
  IconDashed,
  IconDoc,
  IconFlow,
  IconInfo,
  IconList,
  IconSliders,
  IconSteps,
} from "./icons";

export type SideTab = 0 | 1 | 2 | 3;
export type WorkspaceTab = "identitas" | "dasar" | "prosedur" | "pengesahan" | "pratinjau";
type StatusKind = "ok" | "wr" | "dt";

/** Satu menu = satu halaman kerja. Tidak ada submenu: setiap baris membuka halaman yang berbeda. */
interface StructItem {
  id: WorkspaceTab;
  label: string;
  /** keterangan singkat di bawah nama menu, mis. jumlah langkah */
  hint: string;
  status: StatusKind;
  onClick: () => void;
}

export const WORKSPACE_TABS: { id: WorkspaceTab; label: string; Icon: () => React.JSX.Element }[] = [
  { id: "identitas", label: "Identitas", Icon: IconInfo },
  { id: "dasar", label: "Dasar SOP", Icon: IconDoc },
  { id: "prosedur", label: "Prosedur", Icon: IconSteps },
  { id: "pengesahan", label: "Pengesahan dan revisi", Icon: IconClock },
  { id: "pratinjau", label: "Pratinjau dan cetak", Icon: IconDoc },
];

const SIDE_TABS: { id: SideTab; label: string; Icon: () => React.JSX.Element }[] = [
  { id: 0, label: "Struktur", Icon: IconList },
  { id: 1, label: "Audit", Icon: IconClock },
  { id: 2, label: "Komen", Icon: IconComment },
  { id: 3, label: "Status", Icon: IconFlow },
];

const STATUS_LABEL: Record<StatusKind, string> = {
  ok: "lengkap",
  wr: "perlu dicek",
  dt: "belum diisi",
};

function makeSeededDots() {
  let s = 7;
  const rand = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: 90 }, (_, i) => ({
    id: i,
    cx: Number((rand() * 280).toFixed(1)),
    cy: Number((rand() * 620).toFixed(1)),
    r: Number((0.4 + rand() * 0.8).toFixed(2)),
    o: Number((0.3 + rand() * 0.6).toFixed(2)),
  }));
}

const STAR_DOTS = makeSeededDots();

function StatusGlyph({ status }: { status: StatusKind }) {
  if (status === "ok") return null;
  return (
    <span className={cx("flex", status === "wr" ? "k-wr" : "k-dt")} role="img" aria-label={STATUS_LABEL[status]}>
      {status === "wr" ? <span aria-hidden className="sb-dot-sm" /> : <IconDashed />}
    </span>
  );
}

interface SidebarProps {
  sop: Sop;
  issues: Issue[];
  doc: DocRecord | null;
  prefs: UiPrefs;
  collapsed: boolean;
  onToggleCollapse: () => void;
  sideTab: SideTab;
  onSideTab: (tab: SideTab) => void;
  workspaceTab: WorkspaceTab;
  onWorkspaceTab: (tab: WorkspaceTab) => void;
  tabIssues: Record<WorkspaceTab, { n: number; error: boolean }>;
  onWorkspaceTabKey: (e: ReactKeyboardEvent, index: number) => void;
  onOpenDrafts: () => void;
  onOpenSettings: () => void;
  onJumpDoc: (railTab: "kelengkapan" | "tampilan") => void;
  onAddComment: (target: string, text: string) => void;
  onReplyComment: (commentId: string, text: string) => void;
  userInitials: string;
  userName: string;
  /** akun ini yang sedang ditunggu keputusannya */
  decisionForMe: boolean;
  userUnit: string;
  /** log audit dokumen ini (terlama di depan) */
  auditLog: AuditEntry[];
}

export default function EditorSidebar(props: SidebarProps) {
  const {
    sop,
    issues,
    doc,
    prefs,
    collapsed,
    onToggleCollapse,
    sideTab,
    onSideTab,
    workspaceTab,
    onWorkspaceTab,
    tabIssues,
    onWorkspaceTabKey,
    onOpenDrafts,
    onOpenSettings,
    onJumpDoc,
    onAddComment,
    onReplyComment,
    userInitials,
    userName,
    userUnit,
    auditLog,
  } = props;

  const [composing, setComposing] = useState(false);
  const [commentTarget, setCommentTarget] = useState("Umum");
  const [commentText, setCommentText] = useState("");
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  const scrollRef = useRef<HTMLDivElement>(null);
  const [fadeTop, setFadeTop] = useState(false);
  const [fadeBot, setFadeBot] = useState(false);

  const updateScrollFade = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const allowTop = sideTab >= 2;
    setFadeTop(allowTop && el.scrollTop > 2);
    setFadeBot(el.scrollTop + el.clientHeight < el.scrollHeight - 2);
  }, [sideTab]);

  useEffect(() => {
    updateScrollFade();
  }, [updateScrollFade, sideTab, sop.steps.length, doc?.history.length, doc?.comments.length, doc?.activeDraftId, collapsed]);

  const flatItems: StructItem[] = useMemo(() => {
    const m = sop.meta;
    const hasKop = Boolean(m.organization.trim() && m.unit.trim());
    const hasId = Boolean(m.title.trim() && m.number.trim() && m.createdAt.trim());
    const hasBody = Boolean(
      m.purpose.trim() ||
        m.scope.trim() ||
        m.legalBasis.trim() ||
        m.qualifications.trim() ||
        m.relations.trim() ||
        m.equipment.trim() ||
        m.warning.trim() ||
        m.recording.trim() ||
        m.recordingRecords.length > 0 ||
        sop.definitions.length > 0 ||
        sop.relatedDocs.length > 0,
    );
    const hasSign = Boolean(sop.approval.approver && (sop.approval.reviewer || !needsReviewer(sop.approval.owner?.accountId)));
    const stepIssueIds = new Set(issues.filter((i) => i.stepId).map((i) => i.stepId!));
    const unnamedActor = sop.actors.some((a) => a.name.trim() === "");
    const emptyStep = sop.steps.some((s) => !s.text.trim());
    const infoDoc = docInfo(sop);
    const procStatus: StatusKind = unnamedActor || stepIssueIds.size > 0 ? "wr" : emptyStep ? "dt" : "ok";
    const printStatus: StatusKind = issues.length > 0 || infoDoc.overflow ? "wr" : "ok";
    const plural = (n: number, word: string) => `${n} ${word}`;
    return [
      { id: "identitas", label: "Identitas", hint: "Kop, judul, nomor, tanggal", status: hasKop && hasId ? "ok" : "wr", onClick: () => onWorkspaceTab("identitas") },
      { id: "dasar", label: "Dasar SOP", hint: "Tujuan, ruang lingkup, acuan", status: hasBody ? "ok" : "dt", onClick: () => onWorkspaceTab("dasar") },
      {
        id: "prosedur",
        label: "Prosedur",
        hint: `${plural(sop.actors.length, "pelaksana")} · ${plural(sop.steps.length, "langkah")}`,
        status: procStatus,
        onClick: () => onWorkspaceTab("prosedur"),
      },
      { id: "pengesahan", label: "Pengesahan dan revisi", hint: "Pemeriksa, pengesah, versi", status: hasSign ? "ok" : "dt", onClick: () => onWorkspaceTab("pengesahan") },
      {
        id: "pratinjau",
        label: "Pratinjau dan cetak",
        hint: issues.length > 0 ? `${plural(issues.length, "masalah")} perlu dicek` : "Siap dicetak",
        status: printStatus,
        onClick: () => onJumpDoc(issues.length > 0 ? "kelengkapan" : "tampilan"),
      },
    ];
  }, [sop, issues, onWorkspaceTab, onJumpDoc]);

  const warnCount = useMemo(() => flatItems.filter((x) => x.status === "wr").length, [flatItems]);
  const commentCount = doc?.comments.length ?? 0;

  const badgeCounts: [number, number, number, number] = [warnCount, 0, commentCount, 0];

  const activeDraftName = doc?.drafts.find((d) => d.id === doc.activeDraftId)?.name ?? `Draf ${sop.meta.version || "1.0"}`;
  const stageIdx = sop.status === "draft" ? 0 : sop.status === "review" ? 1 : sop.status === "approved" ? 2 : 3;
  const maxStage = APPROVAL_STAGES.length - 1;

  const submitComment = () => {
    const trimmed = commentText.trim();
    if (!trimmed) return;
    onAddComment(commentTarget, trimmed);
    setCommentText("");
    setComposing(false);
  };

  const submitReply = (commentId: string) => {
    const trimmed = replyText.trim();
    if (!trimmed) return;
    onReplyComment(commentId, trimmed);
    setReplyText("");
    setReplyOpenId(null);
  };

  return (
    <aside
      id="sidebar"
      aria-label="Navigasi dan panel SOP"
      data-collapsed={collapsed}
      className="side no-print"
    >
      {prefs.theme === "space" && (
        <svg className="sb-dust" viewBox="0 0 280 620" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          {STAR_DOTS.map((d) => (
            <circle key={d.id} cx={d.cx} cy={d.cy} r={d.r} fill="#fff" fillOpacity={d.o} />
          ))}
        </svg>
      )}

      {/* Bilah bawah pada layar HP (< 1024px) */}
      <div role="tablist" aria-label="Bagian editor" className="side-mobile">
        {WORKSPACE_TABS.map((t, i) => {
          const ti = tabIssues[t.id];
          return (
            <button
              key={t.id}
              role="tab"
              id={`tab-mob-${t.id}`}
              aria-label={t.label}
              aria-selected={workspaceTab === t.id}
              aria-controls={`panel-${t.id}`}
              tabIndex={workspaceTab === t.id ? 0 : -1}
              onClick={() => onWorkspaceTab(t.id)}
              onKeyDown={(e) => onWorkspaceTabKey(e, i)}
              className="mob-nav-btn"
            >
              <span className="relative inline-flex">
                <t.Icon />
                {ti.n > 0 && (
                  <span aria-hidden className={cx("badge nav-badge", ti.error && "badge-error")}>
                    {ti.n}
                  </span>
                )}
              </span>
              <span>{t.label}</span>
              {ti.n > 0 && <span className="sr-only">, {ti.n} masalah</span>}
            </button>
          );
        })}
      </div>

      {/* Sidebar desktop (>= 1024px) */}
      <div className="side-desktop">
        {collapsed ? (
          <>
            <Link href="/" aria-label="Editor SOP, kembali ke beranda" title="Beranda">
              <BrandMark onDark />
            </Link>
            <div className="sb-rl">
              {SIDE_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={cx("sb-rb", sideTab === t.id && "on")}
                  onClick={() => {
                    onSideTab(t.id);
                    onToggleCollapse();
                  }}
                  title={t.label}
                  aria-label={`${t.label}${badgeCounts[t.id] ? ` (${badgeCounts[t.id]})` : ""}`}
                >
                  <t.Icon />
                  {badgeCounts[t.id] > 0 && <em className="sb-dot-em" aria-hidden="true" />}
                </button>
              ))}
            </div>
            <div className="flex-1" />
            <button
              type="button"
              className="sb-av"
              onClick={onOpenSettings}
              aria-label="Buka pengaturan"
              title="Pengaturan"
              style={{ width: 34, height: 34, background: "var(--sel)", color: "#fff", cursor: "pointer" }}
            >
              {userInitials}
            </button>
          </>
        ) : (
          <>
            <div className="sb-lr">
              <Link href="/" className="flex items-center gap-2.5 text-white no-underline" aria-label="Editor SOP, kembali ke beranda">
                <BrandMark onDark />
                <span>Editor SOP</span>
              </Link>
              <button
                type="button"
                className="sb-ib ml-auto"
                onClick={onToggleCollapse}
                aria-expanded={true}
                aria-controls="sidebar"
                aria-label="Ciutkan sidebar"
                title="Ciutkan sidebar (Ctrl B)"
              >
                <IconCollapseLeft />
              </button>
            </div>

            <div className="sb-idn">
              <span className="sb-idn-title" title={sop.meta.title || "SOP tanpa judul"}>
                {sop.meta.title || "SOP tanpa judul"}
              </span>
              <button
                type="button"
                className="sb-vb"
                onClick={onOpenDrafts}
                aria-label="Kelola draf dan versi"
                title="Kelola draf dan versi"
              >
                <span className="sb-chip">{sop.status === "draft" ? activeDraftName : `${DOC_STATUS_LABEL[sop.status]} · v${sop.meta.version || "1.0"}`}</span>
                <IconChevron dir="down" size={12} />
              </button>
            </div>

            <div className="sb-pn" role="tablist" aria-label="Panel sidebar">
              {SIDE_TABS.map((t) => {
                const active = sideTab === t.id;
                const badge = badgeCounts[t.id];
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={cx("sb-p", active && "on")}
                    onClick={() => onSideTab(t.id)}
                    title={t.label}
                    aria-label={`${t.label}${badge ? ` (${badge})` : ""}`}
                  >
                    <t.Icon />
                    {active && <span>{t.label}</span>}
                    {badge > 0 && !active && <em className="sb-dot-em" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>

            <div className="sb-pane">
              <div
                ref={scrollRef}
                onScroll={updateScrollFade}
                className={cx("sb-sc", fadeTop && "ft", fadeBot && "fb")}
                tabIndex={0}
                role="region"
                aria-label={`Daftar ${SIDE_TABS[sideTab].label}`}
              >
                {sideTab === 0 &&
                  flatItems.map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      className={cx("sb-r sb-nav", workspaceTab === it.id && "on")}
                      aria-current={workspaceTab === it.id ? "page" : undefined}
                      onClick={it.onClick}
                    >
                      <span className="sb-el">
                        <span className="sb-nt">{it.label}</span>
                        <span className="sb-nh">{it.hint}</span>
                      </span>
                      {it.status !== "ok" && (
                        <span className="sb-cnt">
                          <StatusGlyph status={it.status} />
                        </span>
                      )}
                    </button>
                  ))}

                {sideTab === 1 && (
                  <div>
                    {auditLog.length === 0 ? (
                      <p className="px-2 py-4 text-xs" style={{ color: "var(--mu)" }}>
                        Belum ada aktivitas audit.
                      </p>
                    ) : (
                      [...auditLog].reverse().map((entry) => (
                        <div key={entry.id} className="sb-ev">
                          <span className="sb-av">{initialsOf(entry.actor)}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block line-clamp-3 break-words text-white/95" title={entry.detail}>{tidyAuditDetail(entry.detail)}</span>
                            <span className="text-xs" style={{ color: "var(--mu)" }}>
                              {entry.actor} · {new Date(entry.at).toLocaleString("id-ID")}
                            </span>
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {sideTab === 2 && (
                  <div>
                    {(doc?.comments ?? []).length === 0 ? (
                      <p className="px-2 py-4 text-xs" style={{ color: "var(--mu)" }}>
                        Belum ada komentar. Tambahkan catatan untuk kolaborator atau peninjau di bawah.
                      </p>
                    ) : (
                      (doc?.comments ?? []).map((c) => (
                        <div key={c.id} className="sb-th">
                          <span className="sb-av">{c.initials}</span>
                          <div className="min-w-0 flex-1">
                            <span className="block text-xs" style={{ color: "var(--mu)" }}>
                              pada {c.target} · {c.date}
                            </span>
                            <span className="my-0.5 block text-white">{c.text}</span>
                            {c.replies.map((r) => (
                              <div key={r.id} className="mt-1.5 border-l-2 border-white/20 pl-2 text-xs">
                                <span className="font-semibold text-white">{r.author}</span>{" "}
                                <span style={{ color: "var(--mu)" }}>· {r.time}</span>
                                <p className="text-white/90">{r.text}</p>
                              </div>
                            ))}
                            {replyOpenId === c.id ? (
                              <div className="mt-1.5 flex gap-1">
                                <input
                                  aria-label="Balas komentar"
                                  className="h-7 min-w-0 flex-1 rounded bg-white px-2 text-xs text-[#16213e]"
                                  placeholder="Tulis balasan…"
                                  value={replyText}
                                  onChange={(e) => setReplyText(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      submitReply(c.id);
                                    }
                                    if (e.key === "Escape") setReplyOpenId(null);
                                  }}
                                />
                                <button
                                  type="button"
                                  className="h-7 rounded px-2 text-xs font-semibold text-white"
                                  style={{ background: "var(--acc)" }}
                                  onClick={() => submitReply(c.id)}
                                >
                                  Kirim
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="mt-0.5 border-0 bg-transparent p-0 text-xs underline"
                                style={{ color: "var(--mu)" }}
                                onClick={() => {
                                  setReplyOpenId(c.id);
                                  setReplyText("");
                                }}
                              >
                                {c.replies.length > 0 ? `${c.replies.length} balasan · Balas` : "Balas"}
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {sideTab === 3 && (
                  <div>
                    {APPROVAL_STAGES.map(([name, owner], i) => ({ name, owner, i })).filter((s) => s.i !== 1 || needsReviewer(sop.approval.owner?.accountId)).map(({ name, owner, i }, n) => {
                      const stateClass =
                        i < stageIdx || (i === maxStage && stageIdx >= maxStage)
                          ? "s-d"
                          : i === stageIdx
                            ? "s-c"
                            : "s-p";
                      return (
                        <div key={name} className={cx("sb-sg", stateClass)}>
                          <span className="sb-dotc">{stateClass === "s-d" ? "✓" : n + 1}</span>
                          <span className="sb-sn">
                            <b>{name}</b>
                            {stateClass === "s-c" && <small>{owner}</small>}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {sideTab === 2 && (
                <div className="sb-pin">
                  {composing ? (
                    <div className="grid gap-1.5 rounded-lg p-2" style={{ background: "var(--sb2)" }}>
                      <select
                        aria-label="Bagian yang dikomentari"
                        className="h-7 rounded bg-white px-2 text-xs text-[#16213e]"
                        value={commentTarget}
                        onChange={(e) => setCommentTarget(e.target.value)}
                      >
                        <option value="Umum">Umum</option>
                        <option value="Informasi SOP">Informasi SOP</option>
                        <option value="Dokumen">Dokumen</option>
                        {sop.steps.map((s, idx) => (
                          <option key={s.id} value={`Langkah ${idx + 1}`}>
                            Langkah {idx + 1}
                          </option>
                        ))}
                      </select>
                      <textarea
                        aria-label="Isi komentar"
                        rows={2}
                        className="rounded bg-white p-2 text-xs text-[#16213e]"
                        placeholder="Tulis komentar…"
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                            e.preventDefault();
                            submitComment();
                          }
                          if (e.key === "Escape") setComposing(false);
                        }}
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          className="h-7 rounded px-2.5 text-xs text-white/80 hover:bg-white/10"
                          onClick={() => setComposing(false)}
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          className="h-7 rounded px-3 text-xs font-semibold text-white"
                          style={{ background: "var(--acc)" }}
                          onClick={submitComment}
                        >
                          Kirim
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="sb-r"
                      style={{ background: "var(--sb2)", color: "var(--mu)" }}
                      onClick={() => setComposing(true)}
                    >
                      Tulis komentar…
                    </button>
                  )}
                </div>
              )}

              {sideTab === 3 && (
                <div className="sb-pin">
                  <p className="rounded-lg px-3 py-2 text-xs" style={{ background: "var(--sb2)", color: "var(--mu)" }}>
                    Perubahan status dan keputusan dilakukan di bagian Pengesahan dan revisi. Dokumen di luar status Draf terkunci.
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              className="sb-ur"
              onClick={onOpenSettings}
              aria-label="Buka pengaturan"
            >
              <span className="sb-av">{userInitials}</span>
              <span className="sb-un">
                <b>{userName}</b>
                <small>{userUnit}</small>
              </span>
              <span className="sb-ib" aria-hidden="true">
                <IconSliders />
              </span>
            </button>
          </>
        )}
      </div>
    </aside>
  );
}
