"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cx } from "@/lib/files";
import { DOC_STATUS_LABEL } from "@/domain/sop";
import { pendingDecisionBy } from "@/store/access";
import { docStatusOf, formatRelativeDate } from "@/store/workspace";
import { IconChevron, IconClock, IconClose, IconFile, IconFolder, IconPeople, IconPlus, IconSearch } from "../icons";
import type { PopoversProps } from "./types";

/* ---------- 1. Berkas Popup ---------- */
export default function FilesPopover({
  filesAnchorRef,
  workspace,
  currentSopId,
  accountId,
  onClose,
  onOpenSop,
  onCreateSop,
  canCreate,
  onCreateFolder,
}: PopoversProps) {
  const currentDoc = workspace.docs[currentSopId];
  const initialPath = useMemo(() => {
    if (!currentDoc?.folderId) return [];
    const chain: string[] = [];
    let cur: string | null = currentDoc.folderId;
    const guard = new Set<string>();
    while (cur && !guard.has(cur)) {
      guard.add(cur);
      const f = workspace.folders.find((x) => x.id === cur);
      if (!f) break;
      chain.unshift(f.id);
      cur = f.parentId;
    }
    return chain;
  }, [currentDoc?.folderId, workspace.folders]);

  const [path, setPath] = useState<(string | "__recent" | "__shared")[]>(initialPath);
  const [query, setQuery] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [folderError, setFolderError] = useState("");
  const nfRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (creatingFolder) nfRef.current?.focus();
  }, [creatingFolder]);

  const cur = path[path.length - 1] ?? null;
  const isCollection = cur === "__recent" || cur === "__shared";
  const allDocs = useMemo(
    () => Object.values(workspace.docs).filter((doc) =>
      doc.ownerId === accountId || doc.shares.some((share) => share.accountId === accountId),
    ),
    [accountId, workspace.docs],
  );

  const countInFolder = (folderId: string): number => {
    const direct = allDocs.filter((d) => d.folderId === folderId).length;
    const children = workspace.folders.filter((f) => f.parentId === folderId);
    return direct + children.reduce((acc, ch) => acc + countInFolder(ch.id), 0);
  };

  const recentDocs = useMemo(
    () => [...allDocs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [allDocs],
  );
  const sharedDocs = useMemo(() => allDocs.filter((doc) => doc.ownerId !== accountId), [accountId, allDocs]);

  const qLower = query.trim().toLowerCase();
  const rootFolders = workspace.folders.filter((f) => f.parentId === null);
  const currentSubfolders = cur && !isCollection ? workspace.folders.filter((f) => f.parentId === cur) : [];
  const currentDocs = cur === "__recent"
    ? recentDocs
    : cur === "__shared"
      ? sharedDocs
      : cur
        ? allDocs.filter((d) => d.folderId === cur)
        : [];

  const filteredFolders = (cur ? currentSubfolders : rootFolders).filter((f) =>
    qLower ? f.name.toLowerCase().includes(qLower) : true,
  );
  const filteredDocs = (qLower && !cur ? allDocs : currentDocs).filter((d) =>
    qLower ? (d.title || "SOP tanpa judul").toLowerCase().includes(qLower) : true,
  );

  const submitFolder = () => {
    const trimmed = folderName.trim();
    if (!trimmed) {
      nfRef.current?.focus();
      return;
    }
    const ok = onCreateFolder(cur && !isCollection ? cur : null, trimmed);
    if (!ok) {
      setFolderError("Nama folder sudah ada.");
      nfRef.current?.focus();
      return;
    }
    setFolderName("");
    setFolderError("");
    setCreatingFolder(false);
  };

  const folderLabel = (id: string) => {
    if (id === "__recent") return "Terbaru";
    if (id === "__shared") return "Dari rekan";
    return workspace.folders.find((f) => f.id === id)?.name ?? "Folder";
  };

  const longPath = path.length > 3;
  const shownPath = longPath ? path.slice(-2) : path;
  const offset = path.length - shownPath.length;

  /* posisi: tepat di bawah tombol Berkas, rata kiri dengan tombol, dijaga agar tidak keluar layar */
  const rect = filesAnchorRef?.current?.getBoundingClientRect();
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const left = rect ? Math.max(12, Math.min(rect.left, vw - 380 - 12)) : 12;
  const top = rect ? Math.round(rect.bottom + 8) : 56;

  return (
    <div
      role="dialog"
      aria-label="Berkas SOP"
      className="pop-card"
      style={{
        left,
        top,
        width: 380,
        height: 450,
        maxHeight: `calc(100vh - ${top}px - 12px)`,
        padding: 10,
      }}
    >
      {/* Header / Breadcrumb */}
      {cur ? (
        <div className="flex h-8.5 items-center gap-0.5">
          <button
            type="button"
            className="grid h-7 w-7 place-items-center rounded-lg border-0 bg-transparent text-ink hover:bg-[#eef1f6]"
            aria-label="Kembali"
            onClick={() => {
              setPath((p) => p.slice(0, -1));
              setCreatingFolder(false);
            }}
          >
            ←
          </button>
          <button
            type="button"
            className="rounded-md border-0 bg-transparent px-1.5 py-1 text-xs font-medium text-muted hover:bg-[#eef1f6]"
            onClick={() => {
              setPath([]);
              setCreatingFolder(false);
            }}
          >
            Semua
          </button>
          {longPath && (
            <>
              <span aria-hidden className="text-muted"><IconChevron dir="right" size={12} /></span>
              <button
                type="button"
                className="rounded-md border-0 bg-transparent px-1.5 py-1 text-xs text-muted hover:bg-[#eef1f6]"
                aria-label="Folder di atasnya"
                onClick={() => setPath((p) => p.slice(0, offset))}
              >
                …
              </button>
            </>
          )}
          {shownPath.map((id, idx) => {
            const isLast = idx === shownPath.length - 1;
            return (
              <span key={id} className="flex items-center gap-0.5">
                <span aria-hidden className="text-muted"><IconChevron dir="right" size={12} /></span>
                <button
                  type="button"
                  className={cx(
                    "max-w-[110px] truncate rounded-md border-0 bg-transparent px-1.5 py-1 text-xs hover:bg-[#eef1f6]",
                    isLast ? "font-bold text-ink" : "text-muted",
                  )}
                  onClick={() => setPath((p) => p.slice(0, offset + idx + 1))}
                >
                  {folderLabel(id)}
                </button>
              </span>
            );
          })}
        </div>
      ) : (
        <div className="flex h-8.5 items-center px-2">
          <b className="text-sm">Berkas</b>
          <span className="ml-auto text-xs text-muted">{allDocs.length} SOP</span>
        </div>
      )}

      {/* Search */}
      <div className="my-1 flex h-8.5 items-center gap-2 rounded-lg bg-[#f1f4f9] px-2.5 text-muted">
        <IconSearch />
        <input
          type="search"
          aria-label={cur ? `Cari di ${folderLabel(cur)}` : "Cari di semua folder"}
          placeholder={cur ? `Cari di ${folderLabel(cur)}` : "Cari di semua folder"}
          className="min-w-0 flex-1 border-0 bg-transparent text-xs text-ink outline-none placeholder:text-muted"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {/* Content */}
      <div className="min-h-0 flex-1 overflow-y-auto py-1">
        {creatingFolder && (
          <div className="mb-1 rounded-lg bg-action-soft p-1.5">
            <div className="flex items-center gap-2">
              <span className="text-ink"><IconFolder /></span>
              <input
                ref={nfRef}
                aria-label="Nama folder baru"
                placeholder="Nama folder baru"
                className="h-7 min-w-0 flex-1 rounded-md border-0 bg-white px-2 text-xs text-ink shadow-[0_0_0_2px_var(--color-action)] outline-none"
                value={folderName}
                onChange={(e) => {
                  setFolderName(e.target.value);
                  setFolderError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    submitFolder();
                  }
                  if (e.key === "Escape") {
                    setCreatingFolder(false);
                    setFolderError("");
                  }
                }}
              />
              <button
                type="button"
                className="h-7 rounded-md border-0 px-2.5 text-xs font-semibold text-white"
                style={{ background: "var(--color-action)" }}
                onClick={submitFolder}
              >
                Buat
              </button>
              <button
                type="button"
                aria-label="Batal"
                className="grid h-7 w-7 place-items-center rounded-md border-0 bg-white/70 text-ink hover:bg-white"
                onClick={() => {
                  setCreatingFolder(false);
                  setFolderError("");
                }}
              >
                <IconClose />
              </button>
            </div>
            {folderError && <p className="mt-1 pl-6 text-xs text-danger">{folderError}</p>}
          </div>
        )}

        {!cur && !qLower && (
          <>
            <div className="px-3 pb-0.5 pt-1 text-xs text-muted">Koleksi</div>
            <button type="button" className="pop-row" onClick={() => setPath(["__recent"])}>
              <IconClock />
              <span>Terbaru</span>
              <span className="pop-m">
                {recentDocs.length} <IconChevron dir="right" size={12} />
              </span>
            </button>
            <button type="button" className="pop-row" onClick={() => setPath(["__shared"])}>
              <IconPeople />
              <span>Dari rekan</span>
              <span className="pop-m">
                {sharedDocs.length} <IconChevron dir="right" size={12} />
              </span>
            </button>
            <div className="px-3 pb-0.5 pt-2 text-xs text-muted">Divisi</div>
          </>
        )}

        {filteredFolders.map((f) => (
          <button
            key={f.id}
            type="button"
            className="pop-row"
            onClick={() => {
              setPath((p) => [...p, f.id]);
              setCreatingFolder(false);
            }}
          >
            <IconFolder />
            <span className="min-w-0 flex-1 truncate">{f.name}</span>
            <span className="pop-m">
              {countInFolder(f.id)} <IconChevron dir="right" size={12} />
            </span>
          </button>
        ))}

        {filteredDocs.map((d) => {
          const isCurrent = d.id === currentSopId;
          return (
            <button
              key={d.id}
              type="button"
              className={cx("pop-row", isCurrent && "on")}
              onClick={() => {
                onOpenSop(d.id);
                onClose();
              }}
            >
              <IconFile />
              <span className="min-w-0 flex-1 truncate" title={d.number}>{d.title || "SOP tanpa judul"}</span>
              {d.ownerId !== accountId && <span className="pop-m">{d.ownerName}</span>}
              {pendingDecisionBy(d)?.accountId === accountId ? (
                <span className="pop-m font-semibold text-action">menunggu Anda</span>
              ) : docStatusOf(d) !== "draft" ? (
                <span className="pop-m">{DOC_STATUS_LABEL[docStatusOf(d)]}</span>
              ) : null}
              <span className="pop-m">{isCurrent ? "dibuka sekarang" : formatRelativeDate(d.updatedAt)}</span>
            </button>
          );
        })}

        {cur && filteredFolders.length === 0 && filteredDocs.length === 0 && !creatingFolder && (
          <div className="px-3 py-8 text-center text-xs text-muted">
            {cur === "__shared"
              ? "Belum ada SOP yang dibagikan."
              : "Folder kosong.\nBuat SOP atau subfolder di sini."}
          </div>
        )}
      </div>

      {/* Primary footer actions */}
      <div className="flex gap-1.5 pt-1.5">
        {canCreate && (
          <button
          type="button"
          className="btn btn-primary flex-1 text-xs"
          onClick={() => {
            onCreateSop(cur && !isCollection ? cur : null); /* null: folder unit milik akun */
            onClose();
          }}
        >
          <IconPlus /> SOP baru{cur && !isCollection ? " di sini" : ""}
        </button>
          )}
        {!isCollection && (
          <button
            type="button"
            className="btn text-xs"
            onClick={() => {
              setCreatingFolder((v) => !v);
              setFolderError("");
            }}
          >
            <IconFolder /> Folder baru
          </button>
        )}
      </div>

    </div>
  );
}
