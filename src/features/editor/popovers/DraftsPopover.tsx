"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/lib/files";
import { formatRelativeDate } from "@/store/workspace";
import { IconCheck, IconFile, IconLock, IconMore, IconPlus } from "../icons";
import type { PopoversProps } from "./types";

/* ---------- 2. Draft & Version Manager Popover ---------- */
export default function DraftsPopover({
  collapsed,
  doc,
  readOnly = false,
  onSelectDraft,
  onCreateDraft,
  onRenameDraft,
  onDuplicateDraft,
  onDeleteDraft,
  onRestoreVersion,
  onOpenLockDialog,
}: PopoversProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState("");
  const rnRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (renamingId) {
      rnRef.current?.focus();
      rnRef.current?.select();
    }
  }, [renamingId]);

  if (!doc) return null;

  const commitRename = (draftId: string) => {
    const trimmed = renameVal.trim();
    if (trimmed) onRenameDraft(draftId, trimmed);
    setRenamingId(null);
  };

  return (
    <div
      role="dialog"
      aria-label="Kelola draf dan versi"
      className="pop-card"
      style={{
        left: typeof window !== "undefined" && window.innerWidth >= 1024 ? (collapsed ? 76 : 12) : 12,
        top: 96,
        width: 306,
        padding: 8,
      }}
    >
      <div className="px-3 py-1 text-xs text-muted">Draf</div>
      <div className="max-h-56 overflow-y-auto">
        {doc.drafts.map((d) => {
          const isCur = d.id === doc.activeDraftId;
          const isExp = expandedId === d.id;
          const isRen = renamingId === d.id;
          return (
            <div key={d.id}>
              <div className={cx("pop-row min-h-[46px]", isCur && "on")}>
                <span className={cx("flex", isCur ? "text-ok" : "text-muted")}>
                  {isCur ? <IconCheck /> : <IconFile />}
                </span>
                {isRen ? (
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <input
                      ref={rnRef}
                      aria-label="Nama baru"
                      className="h-7 min-w-0 flex-1 rounded-md border-0 bg-white px-2 text-xs text-ink shadow-[0_0_0_2px_var(--color-action)] outline-none"
                      value={renameVal}
                      onChange={(e) => setRenameVal(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          commitRename(d.id);
                        }
                        if (e.key === "Escape") setRenamingId(null);
                      }}
                    />
                    <button
                      type="button"
                      className="h-7 rounded-md border-0 px-2.5 text-xs font-semibold text-white"
                      style={{ background: "var(--color-action)" }}
                      onClick={() => commitRename(d.id)}
                    >
                      Simpan
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      className="pop-dn"
                      disabled={readOnly || !isCur}
                      onClick={() => onSelectDraft(d.id)}
                    >
                      <b>{d.name}</b>
                      <span>{isCur ? "sedang disunting" : formatRelativeDate(d.updatedAt)}</span>
                    </button>
                    <button
                      type="button"
                      className="pop-ib2"
                      aria-label={`Aksi untuk ${d.name}`}
                      aria-expanded={isExp}
                      disabled={readOnly}
                      onClick={() => setExpandedId(isExp ? null : d.id)}
                    >
                      <IconMore />
                    </button>
                  </>
                )}
              </div>
              {isExp && !isRen && (
                <div className="flex gap-1.5 pb-1.5 pl-9 pr-2">
                  <button
                    type="button"
                    className="btn min-h-[26px] px-2.5 text-xs"
                    disabled={readOnly}
                    onClick={() => {
                      setRenamingId(d.id);
                      setRenameVal(d.name);
                      setExpandedId(null);
                    }}
                  >
                    Ganti nama
                  </button>
                  <button
                    type="button"
                    className="btn min-h-[26px] px-2.5 text-xs"
                    disabled={readOnly}
                    onClick={() => {
                      onDuplicateDraft(d.id);
                      setExpandedId(null);
                    }}
                  >
                    Duplikat
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger min-h-[26px] px-2.5 text-xs"
                    disabled={readOnly || isCur || doc.drafts.length < 2}
                    onClick={() => {
                      onDeleteDraft(d.id);
                      setExpandedId(null);
                    }}
                  >
                    Hapus
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="px-3 pb-1 pt-2 text-xs text-muted">Versi tetap</div>
      <div className="max-h-36 overflow-y-auto">
        {doc.versions.length === 0 ? (
          <p className="px-3 py-2 text-xs text-muted">Belum ada versi tetap.</p>
        ) : (
          doc.versions.map((v) => {
            const isExp = expandedId === v.id;
            return (
              <div key={v.id}>
                <div className="pop-row min-h-[46px]">
                  <span className="flex text-muted"><IconLock /></span>
                  <div className="pop-dn">
                    <b>v{v.version}</b>
                    <span>{v.label} · {formatRelativeDate(v.createdAt)}</span>
                  </div>
                  <button
                    type="button"
                    className="pop-ib2"
                    aria-label={`Aksi untuk v${v.version}`}
                    aria-expanded={isExp}
                    disabled={readOnly}
                    onClick={() => setExpandedId(isExp ? null : v.id)}
                  >
                    <IconMore />
                  </button>
                </div>
                {isExp && (
                  <div className="flex gap-1.5 pb-1.5 pl-9 pr-2">
                    <button
                      type="button"
                      className="btn min-h-[26px] px-2.5 text-xs"
                      disabled={readOnly}
                      onClick={() => {
                        onRestoreVersion(v.id);
                        setExpandedId(null);
                      }}
                    >
                      Pulihkan sebagai draf baru
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <p className="pt-2 text-xs text-muted">
        <b>Draf</b> = salinan kerja. <b>Titik versi</b> = simpanan isi saat ini, belum terbit. Penerbitan hanya lewat tab Pengesahan dan revisi.
      </p>
      <div className="grid grid-cols-2 gap-1.5 pt-2">
        <button type="button" className="btn min-w-0 px-2 text-xs" title="Duplikat jadi draf baru" disabled={readOnly} onClick={onCreateDraft}>
          <IconPlus /> Duplikat draf
        </button>
        <button type="button" className="btn btn-primary min-w-0 px-2 text-xs" title="Simpan titik versi" disabled={readOnly} onClick={onOpenLockDialog}>
          Simpan versi…
        </button>
      </div>
    </div>
  );
}
