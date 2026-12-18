"use client";

import { useState } from "react";
import { allAccounts, isInactiveAccount } from "@/domain/accounts";
import { initialsOf, type ShareRole } from "@/store/workspace";
import type { PopoversProps } from "./types";

/* ---------- 4. Bagikan Dialog ---------- */
export default function ShareDialog({ currentSopTitle, accountName, accountId, doc, onClose, onAddShare, onChangeShareRole, onRemoveShare }: PopoversProps) {
  const [recipient, setRecipient] = useState("");
  const [role, setRole] = useState<Exclude<ShareRole, "Pemilik">>("Dapat melihat");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const ownerName = doc?.ownerName || accountName || "Pemilik";
  const shares = (doc?.shares ?? []).filter((share) => share.role !== "Pemilik");
  const sharedIds = new Set(shares.map((share) => share.accountId).filter(Boolean));

  const add = () => {
    if (!recipient || recipient === doc?.ownerId || recipient === accountId || sharedIds.has(recipient)) return;
    onAddShare(recipient, role);
    setRecipient("");
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyState("copied");
      window.setTimeout(() => setCopyState("idle"), 2500);
    } catch {
      setCopyState("error");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Bagikan ${currentSopTitle || "SOP tanpa judul"}`}
      className="pop-card"
      style={{
        left: "50%",
        top: "50%",
        transform: "translate(-50%, -50%)",
        width: 440,
        padding: 18,
        gap: 10,
      }}
    >
      <b className="text-base">Bagikan akses ke &ldquo;{currentSopTitle || "SOP tanpa judul"}&rdquo;</b>
      <p className="text-xs text-muted">
        Data tersimpan di database. Akses berlaku untuk akun yang terdaftar.
      </p>
      <div className="flex gap-1.5">
        <select
          aria-label="Pilih akun penerima"
          className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-[#f1f4f9] px-2 text-xs text-ink"
          value={recipient}
          onChange={(e) => setRecipient(e.target.value)}
        >
          <option value="">Pilih akun penerima</option>
          {allAccounts().filter((account) => account.id !== doc?.ownerId && account.id !== accountId).map((account) => (
            <option key={account.id} value={account.id} disabled={sharedIds.has(account.id)}>
              {account.name} · {account.title}{sharedIds.has(account.id) ? " · sudah dibagikan" : ""}
            </option>
          ))}
        </select>
        <select
          aria-label="Hak akses"
          className="h-9 rounded-lg border border-line bg-[#f1f4f9] px-2 text-xs text-ink"
          value={role}
          onChange={(e) => setRole(e.target.value as Exclude<ShareRole, "Pemilik">)}
        >
          <option value="Dapat menyunting">Dapat menyunting</option>
          <option value="Dapat melihat">Dapat melihat</option>
        </select>
        <button type="button" className="btn btn-primary text-xs" disabled={!recipient || sharedIds.has(recipient)} onClick={add}>
          Tambah
        </button>
      </div>

      <div className="pt-1 text-xs text-muted">Yang memiliki akses</div>
      <div className="max-h-48 overflow-y-auto">
        <div className="pop-row">
          <span className="sb-av">{initialsOf(ownerName)}</span>
          <span className="min-w-0 flex-1 truncate font-medium">{ownerName}</span>
          <span className="pop-m">Pemilik</span>
        </div>
        {shares.map((s) => (
          <div key={s.id} className="pop-row">
            <span className="sb-av">{s.initials}</span>
            <span className="min-w-0 flex-1 truncate font-medium">
              {s.name}
              {s.accountId && isInactiveAccount(s.accountId) && <span className="ml-1.5 text-xs font-normal text-muted">· nonaktif</span>}
            </span>
            <div className="ml-auto flex items-center gap-1">
              <select
                aria-label={`Peran untuk ${s.name}`}
                className="h-7 rounded border border-line bg-white px-1.5 text-xs text-muted"
                value={s.role}
                onChange={(e) => onChangeShareRole(s.id, e.target.value as Exclude<ShareRole, "Pemilik">)}
              >
                <option value="Dapat menyunting">Dapat menyunting</option>
                <option value="Dapat melihat">Dapat melihat</option>
              </select>
              <button
                type="button"
                className="pop-ib2"
                aria-label={`Hapus akses ${s.name}`}
                onClick={() => onRemoveShare(s.id)}
              >
                ×
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2 pt-1">
        <button type="button" className="btn text-xs" onClick={copyLink}>
          {copyState === "copied" ? "Alamat disalin" : "Salin tautan"}
        </button>
        <button type="button" className="btn btn-primary ml-auto text-xs" onClick={onClose}>
          Selesai
        </button>
      </div>
      {copyState === "error" && <p role="status" className="text-xs text-danger">Alamat tidak dapat disalin otomatis. Salin alamat dari bilah alamat browser.</p>}
    </div>
  );
}
