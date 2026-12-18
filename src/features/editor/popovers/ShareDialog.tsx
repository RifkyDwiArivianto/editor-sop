"use client";

import { useState } from "react";
import { allAccounts, isInactiveAccount } from "@/domain/accounts";
import { initialsOf, type ShareRole } from "@/store/workspace";
import type { PopoversProps } from "./types";

/* ---------- 4. Bagikan Dialog ---------- */
export default function ShareDialog({ currentSopTitle, accountName, accountId, doc, onClose, onAddShare, onChangeShareRole, onRemoveShare }: PopoversProps) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<Exclude<ShareRole, "Pemilik">>("Dapat melihat");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const ownerName = doc?.ownerName || accountName || "Pemilik";
  const shares = (doc?.shares ?? []).filter((share) => share.role !== "Pemilik");
  const sharedIds = new Set(shares.map((share) => share.accountId).filter(Boolean));

  const candidates = allAccounts()
    .filter((a) => a.id !== doc?.ownerId && a.id !== accountId && !sharedIds.has(a.id))
    .filter((a) => `${a.name} ${a.title}`.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 6);

  const add = (recipient: string) => {
    if (!recipient || recipient === doc?.ownerId || recipient === accountId || sharedIds.has(recipient)) return;
    onAddShare(recipient, role);
    setQuery("");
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
      <div className="grid gap-1.5">
        <div className="flex gap-1.5">
          <div className="min-w-0 flex-1">
            <label className="label" htmlFor="share-search">Cari orang</label>
            <input id="share-search" type="search" className="field" placeholder="Nama atau jabatan" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
          </div>
          <div>
            <label className="label" htmlFor="share-role">Hak akses</label>
            <select id="share-role" className="field" value={role} onChange={(e) => setRole(e.target.value as Exclude<ShareRole, "Pemilik">)}>
              <option value="Dapat menyunting">Dapat menyunting</option>
              <option value="Dapat melihat">Dapat melihat</option>
            </select>
          </div>
        </div>
        {query.trim() !== "" && (
          <ul aria-label="Hasil pencarian orang" className="max-h-40 overflow-y-auto rounded-md border border-line">
            {candidates.length === 0 && <li className="p-2 text-xs text-muted">Tidak ada akun yang cocok dengan &ldquo;{query.trim()}&rdquo; atau semuanya sudah punya akses.</li>}
            {candidates.map((account) => (
              <li key={account.id} className="flex items-center gap-2 border-b border-line p-2 last:border-b-0">
                <span className="min-w-0 flex-1 truncate text-sm">{account.name} <span className="text-xs text-muted">· {account.title}</span></span>
                <button type="button" className="btn min-h-8 text-xs" onClick={() => add(account.id)}>Tambah</button>
              </li>
            ))}
          </ul>
        )}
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
                className="btn btn-danger min-h-7 px-2 text-xs"
                aria-label={`Hapus akses ${s.name}`}
                onClick={() => onRemoveShare(s.id)}
              >
                Hapus akses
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
