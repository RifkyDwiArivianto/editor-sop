"use client";

import { latestVersionOf, nextVersionOptions } from "@/domain/version";
import { useMemo, useState } from "react";
import { cx } from "@/lib/files";
import type { PopoversProps } from "./types";

/* ---------- 3. Tetapkan sebagai versi Dialog ---------- */
export default function LockVersionDialog({ doc, onClose, onLockVersion }: PopoversProps) {
  const opts = useMemo(() => nextVersionOptions(latestVersionOf(doc?.versions ?? [])), [doc?.versions]);
  const [picked, setPicked] = useState(opts.minor);
  const [note, setNote] = useState("");
  const activeDraftName = doc?.drafts.find((d) => d.id === doc.activeDraftId)?.name ?? "Draf saat ini";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tetapkan sebagai versi"
      className="pop-card"
      style={{
        left: "50%",
        top: "50%",
        transform: "translate(-50%, -50%)",
        width: 440,
        padding: 20,
        gap: 10,
      }}
    >
      <b className="text-base">Tetapkan sebagai versi</b>
      <p className="text-xs text-muted">
        &ldquo;{activeDraftName}&rdquo; disimpan sebagai versi tetap; penyuntingan berikutnya memakai draf baru.
      </p>

      {[
        { v: opts.minor, desc: "Perubahan kecil" },
        { v: opts.major, desc: "Perubahan besar" },
      ].map((opt) => {
        const on = picked === opt.v;
        return (
          <button
            key={opt.v}
            type="button"
            className={cx("pop-row", on && "on")}
            onClick={() => setPicked(opt.v)}
          >
            <span
              className="h-4 w-4 shrink-0 rounded-full"
              style={{ background: on ? "var(--color-action)" : "#d5dbe8" }}
            />
            <b>Versi {opt.v}</b>
            <span className="pop-m">{opt.desc}</span>
          </button>
        );
      })}

      <textarea
        aria-label="Catatan perubahan (opsional)"
        placeholder="Catatan perubahan (opsional)"
        rows={2}
        className="w-full rounded-lg border-0 bg-[#f1f4f9] p-2.5 text-xs text-ink outline-none focus:ring-2 focus:ring-action"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />

      <div className="flex gap-2 pt-1">
        <button type="button" className="btn" onClick={onClose}>
          Batal
        </button>
        <button
          type="button"
          className="btn btn-primary ml-auto"
          onClick={() => onLockVersion(picked, note)}
        >
          Tetapkan versi {picked}
        </button>
      </div>
    </div>
  );
}
