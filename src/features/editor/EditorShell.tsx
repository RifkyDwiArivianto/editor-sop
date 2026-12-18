"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSopStore } from "@/store/sopStore";
import { accountUnitName, canCreateSop, needsReviewer } from "@/domain/accounts";
import { initialsOf, type DocRecord } from "@/store/workspace";
import { accessOf, awaitingDecision, canShare, isReadOnly, myRoleOf, pendingDecisionBy, workspaceForAccount } from "@/store/access";
import { DOC_STATUS_LABEL, type SopMeta } from "@/domain/sop";
import * as ops from "@/domain/ops";
import { validate, type Issue } from "@/domain/validate";
import { docInfo } from "@/domain/docView";
import { cx } from "@/lib/files";
import { useSession } from "@/store/useSession";
import StepsPanel from "../steps/StepsPanel";
import FlowchartPanel from "../flowchart/FlowchartPanel";
import MetaForm from "../meta/MetaForm";
import BasisForm from "../meta/BasisForm";
import ApprovalForm from "../meta/ApprovalForm";
import DocumentPreview from "../preview/DocumentPreview";
import DocumentRail, { type RailTab } from "../preview/DocumentRail";
import Panduan from "./Panduan";
import EditorSidebar, { WORKSPACE_TABS, type SideTab, type WorkspaceTab } from "./EditorSidebar";
import EditorPopovers, { type ActiveOverlay } from "./EditorPopovers";
import { IconChevron, IconClose, IconFolder, IconLock, IconSliders } from "./icons";
import { useEditorDoc } from "./useEditorDoc";
import { ToastHost } from "./toast";
import { useDocHandlers, type Notice } from "./useDocHandlers";

const scrollBehavior = (): ScrollBehavior =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

export default function EditorShell({ id }: { id: string }) {
  const router = useRouter();
  const { ready: sessionReady, account, logout, refreshAccounts, updateProfile, markSignature } = useSession();
  const sop = useSopStore((s) => s.sop);
  const apply = useSopStore((s) => s.apply);
  const saveStatus = useSopStore((s) => s.status);

  const [tab, setTab] = useState<WorkspaceTab>("identitas");
  const [sideTab, setSideTab] = useState<SideTab>(0);
  const [view, setView] = useState<"tabel" | "diagram">("tabel");
  const [splitView, setSplitView] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [confirmPrint, setConfirmPrint] = useState(false);
  const [railTab, setRailTab] = useState<RailTab>("kelengkapan");
  const [showGuide, setShowGuide] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [userChoseSidebar, setUserChoseSidebar] = useState(false);
  const [narrow1600, setNarrow1600] = useState(false);
  const [overlay, setOverlay] = useState<ActiveOverlay>(null);
  const [mobileReadOnly, setMobileReadOnly] = useState(false);
  const [activeField, setActiveField] = useState<string | null>(null);

  const { workspace, workspaceRef, commit, replaceSop, runApproval, prefs, updatePrefs, loadError, saveError } = useEditorDoc(id, account, sessionReady);
  const fileRef = useRef<HTMLInputElement>(null);
  const filesBtnRef = useRef<HTMLButtonElement>(null);

  const docRecord: DocRecord | null = workspace.docs[id] ?? null;
  const readOnly = isReadOnly({ account, doc: docRecord, sop, mobile: mobileReadOnly });
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const canEditCurrentDoc = useCallback(() => !readOnlyRef.current, []);
  const myRole = docRecord && account ? myRoleOf(docRecord, account.id) : null;
  const access = docRecord && account ? accessOf(docRecord, account) : null;
  const userInitials = initialsOf(account?.name ?? "");
  useEffect(() => {
    if (saveError) setNotice({ kind: "error", text: saveError });
  }, [saveError]);

  const handlers = useDocHandlers({
    id,
    account,
    workspaceRef,
    commit,
    replaceSop,
    runApproval,
    setNotice,
    closeOverlay: () => setOverlay(null),
    openSop: (targetId) => router.push(`/editor/${encodeURIComponent(targetId)}`),
    onVersionCreated: () => setTab("identitas"),
    onVersionLocked: () => setSideTab(1),
  });

  const issues = useMemo(() => (sop ? validate(sop) : []), [sop]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setMobileReadOnly(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  /* dokumen selalu tampil di samping form bila layar cukup lebar (≥1280px); di bawah itu lewat tab Pratinjau */
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1280px)");
    const update = () => setSplitView(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const tabIssueList = useMemo(() => {
    const identityIssues = issues.filter((i) => i.field && ["organization", "unit", "title", "number", "version", "createdAt", "effectiveAt", "reviewAt", "revisedAt"].includes(i.field));
    const basisIssues = issues.filter((i) => i.section === "dasar" || (i.field && !identityIssues.includes(i)));
    const approvalIssues = issues.filter((i) => i.section === "pengesahan");
    const procedureIssues = issues.filter((i) => i.stepId || i.section === "prosedur" || (!i.section && !i.field));
    return {
      identitas: identityIssues,
      dasar: basisIssues,
      prosedur: procedureIssues,
      pengesahan: approvalIssues,
      pratinjau: [] as Issue[],
    } as Record<WorkspaceTab, Issue[]>;
  }, [issues]);

  const tabIssues = useMemo(() => {
    const out = {} as Record<WorkspaceTab, { n: number; error: boolean }>;
    (Object.keys(tabIssueList) as WorkspaceTab[]).forEach((k) => {
      out[k] = { n: tabIssueList[k].length, error: tabIssueList[k].some((i) => i.severity === "error") };
    });
    return out;
  }, [tabIssueList]);

  /* panduan singkat: otomatis tampil sekali pada pembukaan pertama */
  useEffect(() => {
    try {
      if (!window.localStorage.getItem("guideSeen")) {
        setShowGuide(true);
        window.localStorage.setItem("guideSeen", "1");
      }
    } catch {
      /* abaikan bila penyimpanan browser dinonaktifkan */
    }
  }, []);

  /* sidebar: ingat pilihan ciut/terbentang; bila belum pernah memilih, ciut di layar menengah */
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("sidebarCollapsed");
      setUserChoseSidebar(saved !== null);
      setCollapsed(saved !== null ? saved === "1" : window.innerWidth < 1280);
    } catch {
      setCollapsed(window.innerWidth < 1280);
    }
  }, []);

  /* aturan lebar: di Prosedur, layar < 1600px memakai rail sempit (kecuali pengguna sudah memilih sendiri) */
  useEffect(() => {
    const media = window.matchMedia("(max-width: 1599px)");
    const update = () => setNarrow1600(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const sidebarCollapsed = userChoseSidebar ? collapsed : collapsed || (tab === "prosedur" && narrow1600);

  const toggleSidebar = useCallback(() => {
    setOverlay(null);
    const next = !sidebarCollapsed;
    setUserChoseSidebar(true);
    setCollapsed(next);
    try {
      window.localStorage.setItem("sidebarCollapsed", next ? "1" : "0");
    } catch {
      /* abaikan bila penyimpanan browser dinonaktifkan */
    }
  }, [sidebarCollapsed]);

  const doPrint = useCallback(() => {
    setConfirmPrint(false);
    handlers.logPrint();
    window.setTimeout(() => window.print(), 500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account, id]);

  const printNow = useCallback(() => {
    setOverlay(null);
    setTab("pratinjau");
    if (issues.length > 0) {
      setRailTab("kelengkapan");
      setConfirmPrint(true);
    } else {
      doPrint();
    }
  }, [issues.length, doPrint]);

  const goToIssue = useCallback((issue: Issue) => {
    if (issue.stepId) {
      const stepId = issue.stepId;
      setTab("prosedur");
      setView("tabel");
      setSelectedId(stepId);
      window.setTimeout(() => {
        document.getElementById(`step-${stepId}`)?.scrollIntoView({ block: "center", behavior: scrollBehavior() });
        document.getElementById(`text-${stepId}`)?.focus({ preventScroll: true });
      }, 60);
    } else if (issue.field) {
      const field = issue.field;
      const basisField = issue.section === "dasar" || ["purpose", "scope", "legalBasis", "relations", "qualifications", "equipment", "warning", "recording"].includes(field);
      setTab(basisField ? "dasar" : "identitas");
      window.setTimeout(() => document.getElementById(`meta-${field}`)?.focus(), 60);
    } else if (issue.section) {
      setTab(issue.section);
    }
  }, []);

  const goToField = useCallback(
    (field: keyof SopMeta) => goToIssue({ code: "meta-missing", severity: "warning", message: "", field }),
    [goToIssue],
  );

  const jumpDoc = useCallback((rt: RailTab) => {
    setTab("pratinjau");
    setRailTab(rt);
  }, []);

  /* bidang formulir yang difokus: kertas di samping mengikutinya */
  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const id = (e.target as HTMLElement | null)?.id;
      if (id?.startsWith("meta-")) setActiveField(id.slice(5));
    };
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, []);

  /* pintasan keyboard global: Ctrl+B (sidebar), Esc (tutup popup), Ctrl+Z/Y (undo/redo), Ctrl+P (cetak) */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && overlay) {
        e.preventDefault();
        setOverlay(null);
        return;
      }
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === "b") {
        e.preventDefault();
        toggleSidebar();
        return;
      }
      if (k === "p") {
        e.preventDefault();
        printNow();
        return;
      }
      if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable='true']")) return;
      const t = useSopStore.temporal.getState();
      if (!canEditCurrentDoc()) return;
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        t.undo();
      } else if ((k === "z" && e.shiftKey) || k === "y") {
        e.preventDefault();
        t.redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canEditCurrentDoc, overlay, printNow, toggleSidebar]);

  const selectFromChart = (stepId: string) => {
    setSelectedId(stepId);
    setView("tabel");
    requestAnimationFrame(() =>
      document.getElementById(`step-${stepId}`)?.scrollIntoView({ block: "nearest", behavior: scrollBehavior() }),
    );
  };

  const importFile = async (file: File) => {
    await handlers.importFile(file);
  };

  const onTabKey = (e: ReactKeyboardEvent, index: number) => {
    const last = WORKSPACE_TABS.length - 1;
    const fwd = e.key === "ArrowRight" || e.key === "ArrowDown";
    const back = e.key === "ArrowLeft" || e.key === "ArrowUp";
    const next = fwd
      ? (index + 1) % WORKSPACE_TABS.length
      : back
        ? (index + last) % WORKSPACE_TABS.length
        : e.key === "Home"
          ? 0
          : e.key === "End"
            ? last
            : -1;
    if (next < 0) return;
    e.preventDefault();
    const nextId = WORKSPACE_TABS[next].id;
    setTab(nextId);
    const desktopEl = document.getElementById(`tab-${nextId}`);
    const mobEl = document.getElementById(`tab-mob-${nextId}`);
    if (desktopEl && desktopEl.offsetParent !== null) desktopEl.focus();
    else mobEl?.focus();
  };

  const ownerAccountId = sop?.approval.owner?.accountId;
  const reviewerId = sop?.approval.reviewer?.accountId;
  const approverId = sop?.approval.approver?.accountId;
  const canSubmitApproval =
    !!sop && !!account && !readOnly && account.id === ownerAccountId &&
    issues.every((issue) => issue.severity !== "error") &&
    !!approverId && approverId !== ownerAccountId &&
    (!needsReviewer(ownerAccountId) || (!!reviewerId && new Set([ownerAccountId, reviewerId, approverId]).size === 3)) &&
    (sop.meta.version === "1.0" || !!sop.approval.changeDescription?.trim());

  const pickFile = () => {
    setOverlay(null);
    fileRef.current?.click();
  };
  const openGuide = () => {
    setOverlay(null);
    setShowGuide(true);
  };
  const waitingForMe = useMemo(() => (account ? awaitingDecision(workspace, account.id) : []), [account, workspace]);
  const pending = docRecord ? pendingDecisionBy({ ...docRecord, drafts: docRecord.drafts.map((d) => (d.id === docRecord.activeDraftId && sop ? { ...d, sop } : d)) }) : null;
  const isDecider = !!pending && pending.accountId === account?.id;
  const goDecide = () => {
    setTab("pengesahan");
    window.setTimeout(() => document.getElementById("rejection-reason")?.scrollIntoView({ block: "center", behavior: scrollBehavior() }), 80);
  };
  const showSplit = splitView && tab !== "pratinjau";
  const flowBeside = splitView && tab === "prosedur";
  const visibleWorkspace = useMemo(() => (account ? workspaceForAccount(workspace, account) : workspace), [account, workspace]);

  if (loadError) {
    return (
      <main className="mx-auto max-w-xl p-8">
        <h1 className="text-2xl font-semibold">SOP ini tidak bisa dibuka</h1>
        <p role="alert" className="mt-3 text-danger">
          {loadError}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/" className="btn">
            Buka SOP milik akun ini
          </Link>
          <Link href="/masuk" className="btn">
            Ganti akun
          </Link>
        </div>
      </main>
    );
  }
  if (!sop) {
    return (
      <main className="p-8 text-muted" role="status">
        Memuat SOP…
      </main>
    );
  }

  return (
    <div className="app-root min-h-screen lg:flex" data-sidebar-theme={prefs.theme}>
      <a
        href="#konten"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:border focus:border-action focus:bg-surface focus:px-3 focus:py-2"
      >
        Lewati ke konten
      </a>

      <EditorSidebar
        sop={sop}
        issues={issues}
        doc={docRecord}
        prefs={prefs}
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebar}
        sideTab={sideTab}
        onSideTab={setSideTab}
        workspaceTab={tab}
        onWorkspaceTab={setTab}
        tabIssues={tabIssues}
        onWorkspaceTabKey={onTabKey}
        onOpenDrafts={() => setOverlay((o) => (o === "drafts" ? null : "drafts"))}
        onOpenSettings={() => setOverlay("settings")}
        onJumpDoc={jumpDoc}
        onAddComment={handlers.addComment}
        onReplyComment={handlers.replyComment}
        userInitials={userInitials}
        decisionForMe={isDecider}
        userName={account?.name ?? ""}
        userUnit={account ? accountUnitName(account) : ""}
        auditLog={workspace.audit.filter((e) => e.docId === id)}
      />

      <div className="min-w-0 flex-1 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] lg:pb-0 print:pb-0">
        <header className="top-bar no-print sm:sticky sm:top-0 sm:z-30">
          <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-2.5 gap-y-2 sm:flex-nowrap px-4 py-2 sm:px-6">
            <Link href="/" className="font-sans text-lg font-semibold text-ink lg:hidden">
              Editor SOP
            </Link>

            <button
              ref={filesBtnRef}
              type="button"
              className="btn min-h-9 border-0 bg-action-soft px-2.5 text-sm text-ink hover:bg-head"
              onClick={() => setOverlay((o) => (o === "files" ? null : "files"))}
              aria-expanded={overlay === "files"}
            >
              <IconFolder />
              <span>Semua SOP</span>
              {waitingForMe.length > 0 && (
                <span
                  className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-action px-1 text-xs font-bold text-white"
                  title={`${waitingForMe.length} SOP menunggu keputusan Anda`}
                  aria-label={`${waitingForMe.length} SOP menunggu keputusan Anda`}
                >
                  {waitingForMe.length}
                </span>
              )}
              <IconChevron dir="down" size={12} />
            </button>

            <h1 className="min-w-0 flex-1 basis-32 font-sans text-lg font-semibold text-ink">
              {readOnly ? (
                <span className="block truncate" title={sop.meta.title || "SOP tanpa judul"}>
                  {sop.meta.title || "SOP tanpa judul"}
                </span>
              ) : (
                <input
                  className="w-full truncate rounded-md border border-transparent bg-transparent px-1.5 py-0.5 font-sans text-lg font-semibold text-ink hover:border-line-strong focus:border-action focus:bg-surface"
                  aria-label="Judul SOP (klik untuk mengganti nama)"
                  placeholder="SOP tanpa judul"
                  value={sop.meta.title}
                  onChange={(e) => apply((s) => ops.updateMeta(s, { title: e.target.value }))}
                />
              )}
            </h1>
            {saveStatus !== "memuat" && (
              <span
                role="status"
                className={cx(
                  "hidden whitespace-nowrap text-xs md:inline",
                  saveStatus === "gagal" ? "text-danger" : saveStatus === "menyimpan" ? "text-muted" : "text-ok",
                )}
              >
                {saveStatus === "menyimpan"
                  ? "Menyimpan…"
                  : saveStatus === "gagal"
                    ? "Gagal menyimpan"
                    : "Tersimpan"}
              </span>
            )}
            {access && access.level !== "explicit" && docRecord && (
              <span className="hidden rounded-full bg-head px-2.5 py-1 text-xs text-muted md:inline-flex">
                {access.level === "published" ? "Hanya baca · SOP terbit" : "Hanya baca · milik"} {docRecord.ownerName}
              </span>
            )}
            {access?.level === "explicit" && sop.status === "draft" && docRecord && account && docRecord.ownerId !== account.id && (
              <span className="hidden rounded-full bg-head px-2.5 py-1 text-xs text-muted md:inline-flex">
                {myRole === "Dapat melihat" ? (
                  <span className="inline-flex items-center gap-1">
                    <IconLock />
                    Dibagikan · Hanya lihat
                  </span>
                ) : (
                  `Dibagikan oleh ${docRecord.ownerName} · Bisa edit`
                )}
              </span>
            )}
            {sop.status !== "draft" && (
              <span className="hidden rounded-full bg-decision-soft px-2.5 py-1 text-xs font-semibold text-decision sm:inline-flex">
                {DOC_STATUS_LABEL[sop.status]}
                {pending ? ` · menunggu ${pending.accountId === account?.id ? "Anda" : pending.name}` : " · terkunci"}
              </span>
            )}

            <div className="flex shrink-0 items-center gap-2">

              {canShare(docRecord, account) && (
                <button type="button" className="btn min-h-9 px-3 text-sm" onClick={() => setOverlay("share")}>
                  Tim &amp; Akses{docRecord ? ` · ${docRecord.shares.length} orang` : ""}
                </button>
              )}

              <span className="lg:hidden">
                <button
                  type="button"
                  className="btn btn-icon min-h-9 w-9"
                  aria-label="Buka pengaturan"
                  onClick={() => setOverlay("settings")}
                >
                  <IconSliders />
                </button>
              </span>

              {isDecider && (
                <button type="button" className="btn btn-primary min-h-9 px-3.5 text-sm" onClick={goDecide}>
                  Beri keputusan
                </button>
              )}
              <button
                type="button"
                className={cx("btn min-h-9 px-3.5 text-sm", tab === "pratinjau" && !isDecider && "btn-primary")}
                onClick={tab === "pratinjau" ? printNow : () => setTab("pratinjau")}
                title={tab === "pratinjau" ? "Cetak (Ctrl+P)" : "Buka pratinjau dokumen"}
              >
                {tab === "pratinjau" ? "Cetak / Simpan PDF" : "Pratinjau & Cetak"}
              </button>
            </div>
          </div>
        </header>

        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          aria-label="Pilih berkas JSON SOP"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) importFile(f);
            e.target.value = "";
          }}
        />

        <ToastHost />

        {notice && (
          <div
            role={notice.kind === "error" ? "alert" : "status"}
            className={cx(
              "no-print mx-auto flex max-w-[1500px] items-start justify-between gap-4 px-4 py-2 sm:px-6",
              notice.kind === "error" ? "bg-danger-soft text-danger" : "bg-action-soft text-ink",
            )}
          >
            <p>{notice.text}</p>
            <button className="btn btn-icon shrink-0" aria-label="Tutup pesan" onClick={() => setNotice(null)}>
              <IconClose />
            </button>
          </div>
        )}

        {sop.status !== "draft" && (
          <div className="no-print mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-decision-soft px-4 py-2 text-sm text-ink sm:px-6">
            <p>
              {sop.status === "published"
                ? "SOP ini sudah terbit dan tidak bisa disunting. Untuk mengubahnya, buat versi baru dari tab Pengesahan dan revisi."
                : sop.status === "obsolete"
                  ? "SOP ini tidak berlaku lagi dan tidak bisa disunting."
                  : "SOP sedang dalam proses persetujuan, jadi isinya terkunci."}
            </p>
            {(sop.status === "review" || sop.status === "approved") && account?.id === ownerAccountId && (
              <button type="button" className="btn min-h-9 text-sm" onClick={handlers.withdraw}>
                Tarik kembali pengajuan
              </button>
            )}
          </div>
        )}

        <main id="konten" tabIndex={-1} className={`mx-auto px-4 py-6 outline-none sm:px-6 ${showSplit ? "max-w-[1800px] xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] xl:items-start xl:gap-5" : "max-w-[1500px]"}`}>
          {/* kolom form = wadah (container): tata letak form mengikuti lebar kolom ini, bukan lebar layar */}
          <div className="@container min-w-0">
          {tab === "prosedur" && (
            <div id="panel-prosedur" role="tabpanel" aria-labelledby="tab-prosedur">
              <div className={cx("no-print mb-4 flex gap-1 @min-[1024px]:hidden", flowBeside && "hidden")} role="group" aria-label="Tampilan">
                <button
                  className={cx("btn flex-1", view === "tabel" && "btn-primary")}
                  aria-pressed={view === "tabel"}
                  onClick={() => setView("tabel")}
                >
                  Isi langkah
                </button>
                <button
                  className={cx("btn flex-1", view === "diagram" && "btn-primary")}
                  aria-pressed={view === "diagram"}
                  onClick={() => setView("diagram")}
                >
                  Flowchart
                </button>
              </div>
              <div className={cx("grid grid-cols-[minmax(0,1fr)] gap-8", !flowBeside && "@min-[1024px]:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]")}>
                <div className={cx(view === "tabel" || flowBeside ? "block" : "hidden", "@min-[1024px]:block")}>
                  <StepsPanel sop={sop} selectedId={selectedId} onSelect={setSelectedId} readOnly={readOnly} />
                </div>
                <div className={flowBeside ? "hidden" : cx(view === "diagram" ? "block" : "hidden", "@min-[1024px]:sticky @min-[1024px]:top-20 @min-[1024px]:block @min-[1024px]:self-start")}>
                  <FlowchartPanel sop={sop} selectedId={selectedId} onSelect={selectFromChart} />
                </div>
              </div>
            </div>
          )}

          {tab === "identitas" && (
            <div id="panel-identitas" role="tabpanel" aria-labelledby="tab-identitas">
              <MetaForm sop={sop} ownerName={docRecord?.ownerName ?? account?.name ?? ""} readOnly={readOnly} />
            </div>
          )}

          {tab === "dasar" && (
            <div id="panel-dasar" role="tabpanel" aria-labelledby="tab-dasar">
              <BasisForm sop={sop} readOnly={readOnly} />
            </div>
          )}

          {tab === "pengesahan" && (
            <div id="panel-pengesahan" role="tabpanel" aria-labelledby="tab-pengesahan">
              <ApprovalForm
                sop={sop}
                account={account}
                readOnly={readOnly}
                actionsDisabled={mobileReadOnly}
                canSubmit={canSubmitApproval}
                onSubmit={handlers.submit}
                onDecision={handlers.decide}
              onWithdraw={handlers.withdraw}
                onCreateVersion={handlers.createVersion}
                issues={issues}
                onGo={goToIssue}
                onOpenSettings={() => setOverlay("settings")}
                audit={workspace.audit.filter((e) => e.docId === sop.id)}
              />
            </div>
          )}

          {tab === "pratinjau" && (
            <div id="panel-pratinjau" role="tabpanel" aria-labelledby="tab-pratinjau" className="@container">
              <div className="grid gap-6 @min-[1100px]:grid-cols-[minmax(0,1fr)_340px] @min-[1100px]:items-start @min-[1100px]:gap-7 print:block">
                <div className="min-w-0">
                  <DocumentPreview sop={sop} onFix={goToField} ownerName={docRecord?.ownerName ?? account?.name ?? ""} printedBy={account?.name ?? ""} />
                </div>
                <DocumentRail
                  className="order-first @min-[1100px]:sticky @min-[1100px]:top-20 @min-[1100px]:order-none @min-[1100px]:max-h-[calc(100vh-6rem)] @min-[1100px]:overflow-auto"
                  info={docInfo(sop)}
                  actorCount={sop.actors.length}
                  issues={issues}
                  tab={railTab}
                  onTab={setRailTab}
                  onGo={goToIssue}
                  confirming={confirmPrint}
                  onPrintAnyway={doPrint}
                  onDismiss={() => setConfirmPrint(false)}
                  onView={(patch) => apply((cur) => ops.updateView(cur, patch))}
                  onReset={() => apply((cur) => ops.resetView(cur))}
                  readOnly={readOnly}
                />
              </div>
            </div>
          )}
          {tab !== "pratinjau" && (() => {
            const idx = WORKSPACE_TABS.findIndex((t) => t.id === tab);
            const next = WORKSPACE_TABS[idx + 1];
            if (!next) return null;
            const list = tabIssueList[tab];
            const must = list.filter((i) => i.severity === "error").length;
            const hints = list.length - must;
            const first = list.find((i) => i.severity === "error") ?? list[0];
            const msg =
              must > 0
                ? `${must} bidang perlu diisi${hints > 0 ? ` · ${hints} disarankan` : ""}.`
                : hints > 0
                  ? `${hints} hal disarankan diperiksa. Tidak menghalangi pengajuan.`
                  : "Halaman ini sudah lengkap.";
            return (
              <nav aria-label="Langkah berikutnya" className="no-print sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] z-20 mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface px-1 py-3 lg:bottom-0">
                <p className="text-sm text-muted">
                  {msg}
                  {first && (
                    <>
                      {" "}
                      <button type="button" className="border-0 bg-transparent p-0 text-sm text-action underline" onClick={() => goToIssue(first)}>
                        Isi sekarang
                      </button>
                    </>
                  )}
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setTab(next.id);
                    window.scrollTo({ top: 0, behavior: scrollBehavior() });
                  }}
                >
                  Lanjut ke {next.label} →
                </button>
              </nav>
            );
          })()}
          </div>
          {showSplit && (
            <aside aria-label="Dokumen langsung" className="no-print sticky top-20 max-h-[calc(100vh-6rem)] min-w-0 overflow-auto rounded-xl bg-head p-3">
              {tab === "prosedur" ? (
                <FlowchartPanel sop={sop} selectedId={selectedId} onSelect={selectFromChart} />
              ) : (
                <DocumentPreview sop={sop} onFix={goToField} ownerName={docRecord?.ownerName ?? account?.name ?? ""} printedBy={account?.name ?? ""} syncPage={tab === "dasar" ? "basis" : tab === "identitas" || tab === "pengesahan" ? "cover" : null} activeField={activeField} />
              )}
            </aside>
          )}
        </main>
      </div>

      {showGuide && <Panduan onClose={() => setShowGuide(false)} />}
      <EditorPopovers
        overlay={overlay}
        onClose={() => setOverlay(null)}
        collapsed={sidebarCollapsed}
        filesAnchorRef={filesBtnRef}
        workspace={visibleWorkspace}
        currentSopId={id}
        currentSopTitle={sop.meta.title}
        accountName={account?.name ?? ""}
        accountEmail={account?.email ?? ""}
        accountTitle={account?.title ?? ""}
        accountId={account?.id ?? ""}
        accountUnit={account ? accountUnitName(account) : ""}
        isAdmin={account?.isAdmin === true}
        canCreate={!!account && canCreateSop(account)}
        readOnly={readOnly}
        doc={docRecord}
        prefs={prefs}
        onUpdatePrefs={updatePrefs}
        onOpenSop={(targetId) => router.push(`/editor/${encodeURIComponent(targetId)}`)}
        onCreateSop={handlers.createSop}
        onCreateFolder={handlers.createFolder}
        onExportJson={handlers.exportJson}
        onImportJson={pickFile}
        onOpenGuide={openGuide}
        onLogout={async () => {
          await logout();
          router.replace("/masuk");
        }}
        onAccountsChanged={async () => {
          await refreshAccounts();
        }}
        onUpdateProfile={updateProfile}
        hasSignature={!!account?.hasSignature}
        onSignatureChanged={markSignature}
        onSelectDraft={handlers.selectDraft}
        onCreateDraft={handlers.createDraft}
        onRenameDraft={handlers.renameDraft}
        onDuplicateDraft={handlers.duplicateDraft}
        onDeleteDraft={handlers.deleteDraft}
        onRestoreVersion={handlers.restoreVersion}
        onOpenLockDialog={() => setOverlay("lockVersion")}
        onLockVersion={handlers.lockVersion}
        onAddShare={handlers.addShare}
        onChangeShareRole={handlers.changeShareRole}
        onRemoveShare={handlers.removeShare}
      />
    </div>
  );
}
