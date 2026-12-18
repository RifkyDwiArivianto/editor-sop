"use client";

import { useEffect, useRef } from "react";

/**
 * Dialog konfirmasi bernama pengganti window.confirm. Memakai <dialog> bawaan:
 * fokus terkunci di dalam, Esc menutup, fokus kembali ke pemicu. Fokus awal di "Batal".
 */
export default function ConfirmDialog({ open, title, children, confirmLabel, danger = true, onConfirm, onCancel }: {
  open: boolean;
  title: string;
  children?: React.ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="m-auto w-[min(420px,calc(100%-32px))] rounded-lg border border-line bg-surface p-0 text-ink shadow-xl backdrop:bg-ink/40"
    >
      {open && (
        <div className="grid gap-3 p-5">
          <h2 id="confirm-title" className="text-lg font-semibold">{title}</h2>
          {children && <div className="text-sm text-muted">{children}</div>}
          <div className="flex justify-end gap-2 pt-2">
            <button className="btn" autoFocus onClick={onCancel}>Batal</button>
            <button className={danger ? "btn btn-danger-solid" : "btn btn-primary"} onClick={onConfirm}>{confirmLabel}</button>
          </div>
        </div>
      )}
    </dialog>
  );
}
