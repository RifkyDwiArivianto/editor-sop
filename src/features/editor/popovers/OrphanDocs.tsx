"use client";

import { useCallback, useEffect, useState } from "react";
import { accountUnitName, allAccounts, canCreateSop } from "@/domain/accounts";
import type { OrphanGroup } from "@/server/transfer";

const STATUS: Record<string, string> = { draft: "Draf", review: "Ditinjau", approved: "Disetujui", published: "Terbit", obsolete: "Tidak berlaku" };

async function errorOf(response: Response, fallback: string): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  return typeof body === "object" && body !== null && "error" in body && typeof body.error === "string" ? body.error : fallback;
}

function Group({ group, onDone }: { group: OrphanGroup; onDone: () => void }) {
  const candidates = allAccounts().filter((account) => canCreateSop(account));
  const [toId, setToId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const movable = group.docs.filter((doc) => !doc.blocked).length;

  const transfer = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/orphans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromId: group.ownerId, toId }),
      });
      if (!response.ok) throw new Error(await errorOf(response, "SOP tidak bisa dialihkan."));
      const result = (await response.json()) as { moved: unknown[]; skipped: unknown[] };
      const target = candidates.find((account) => account.id === toId)?.name ?? "pemilik baru";
      setMessage({
        ok: true,
        text: `${result.moved.length} SOP dialihkan ke ${target}.${result.skipped.length > 0 ? ` ${result.skipped.length} dilewati karena sedang diproses; setelah diputuskan atau ditolak, alihkan lagi.` : ""}`,
      });
      onDone();
    } catch (cause) {
      setMessage({ ok: false, text: cause instanceof Error ? cause.message : "SOP tidak bisa dialihkan." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="grid gap-2 rounded-md border border-line p-2">
      <div className="text-xs"><b>{group.ownerName}</b> <span className="text-muted">· akun nonaktif · {group.docs.length} SOP</span></div>
      <ul className="grid gap-1 text-xs">
        {group.docs.map((doc) => (
          <li key={doc.id} className="flex flex-wrap gap-x-2">
            <span className="font-medium">{doc.number || "(tanpa nomor)"}</span>
            <span>{doc.title}</span>
            <span className="text-muted">· {STATUS[doc.status] ?? doc.status}{doc.blocked ? " · sedang diproses, belum bisa dialihkan" : ""}</span>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <select className="field min-w-0 flex-1" aria-label={`Pemilik baru untuk SOP milik ${group.ownerName}`} value={toId} onChange={(event) => setToId(event.target.value)}>
          <option value="">Pilih pemilik baru…</option>
          {candidates.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.title} · {accountUnitName(account)}</option>)}
        </select>
        <button type="button" className="btn" disabled={busy || !toId || movable === 0} onClick={() => void transfer()}>{busy ? "Mengalihkan…" : `Alihkan ${movable} SOP`}</button>
      </div>
      {message && <p role={message.ok ? "status" : "alert"} className={`text-xs ${message.ok ? "text-ok" : "text-danger"}`}>{message.text}</p>}
    </li>
  );
}

/** SOP yang pemiliknya sudah nonaktif. Hanya tampil bila ada; admin mengalihkannya ke akun aktif agar SOP bisa diajukan atau direvisi lagi. */
export default function OrphanDocs({ reloadKey }: { reloadKey: number }) {
  const [groups, setGroups] = useState<OrphanGroup[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/orphans");
      if (!response.ok) throw new Error(await errorOf(response, "Daftar SOP tanpa pemilik tidak bisa dimuat."));
      setGroups(((await response.json()) as { groups: OrphanGroup[] }).groups);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Daftar SOP tanpa pemilik tidak bisa dimuat.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load, reloadKey]);

  if (groups.length === 0 && !error) return null;
  return (
    <section className="border-t border-line pt-4">
      <h3 className="text-sm font-semibold">SOP tanpa pemilik</h3>
      <p className="mb-3 mt-1 text-xs text-muted">
        Pemilik SOP ini sudah nonaktif, jadi tidak ada yang bisa mengajukan atau merevisinya. Alihkan ke akun aktif. SOP terbit tetap mencatat penyusun lama di versi yang sudah disahkan; SOP yang sedang diperiksa baru bisa dialihkan setelah diputuskan atau ditolak.
      </p>
      {error && <p role="alert" className="mb-2 text-xs text-danger">{error}</p>}
      <ul className="grid gap-2">
        {groups.map((group) => <Group key={group.ownerId} group={group} onDone={() => void load()} />)}
      </ul>
    </section>
  );
}
