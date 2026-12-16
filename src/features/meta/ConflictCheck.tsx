"use client";

import { useCallback, useEffect, useState } from "react";
import type { ConflictReport } from "@/server/conflicts";

const REFERENCE_TEXT = {
  "berlaku": "masih berlaku",
  "tidak-berlaku": "belum terbit atau sudah tidak berlaku",
  "tidak-ditemukan": "tidak ditemukan di daftar SOP",
} as const;

/** Penanda kemungkinan tumpang tindih dengan SOP terbit lain. Hanya petunjuk untuk pemeriksa. */
export default function ConflictCheck({ docId, version }: { docId: string; version: string }) {
  const [report, setReport] = useState<ConflictReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/conflicts?docId=${encodeURIComponent(docId)}`);
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "Pemeriksaan tidak bisa dijalankan.");
      setReport(data as ConflictReport);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pemeriksaan tidak bisa dijalankan.");
    } finally {
      setBusy(false);
    }
  }, [docId]);

  useEffect(() => {
    void load();
  }, [load, version]);

  const badReferences = report?.references.filter((r) => r.state !== "berlaku") ?? [];

  return (
    <section aria-labelledby="conflict-title" className="grid min-w-0 content-start gap-3 rounded-xl bg-surface p-4 @min-[900px]:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="conflict-title" className="serif text-xl font-semibold">Kemungkinan tumpang tindih</h3>
          <p className="text-sm text-muted">Dibandingkan dengan SOP terbit di semua departemen. Ini petunjuk, bukan putusan: periksa sendiri sebelum menyetujui.</p>
        </div>
        <button type="button" className="btn" onClick={load} disabled={busy}>{busy ? "Memeriksa…" : "Periksa ulang"}</button>
      </div>
      {error && <p role="alert" className="text-danger">{error}</p>}
      {report && report.similar.length === 0 && badReferences.length === 0 && <p className="text-sm">Tidak ada SOP terbit yang mirip, dan rujukan antar-SOP aman.</p>}
      {report && report.similar.length > 0 && (
        <ul className="grid gap-2">
          {report.similar.map((item) => (
            <li key={item.number} className="grid gap-1 rounded-lg bg-white p-3 text-sm">
              <p><span className="font-semibold">{item.title || "(tanpa judul)"}</span> <span className="text-muted">· {item.number} · v{item.version}</span></p>
              <p className="text-muted">{item.unit}</p>
              <p className="flex flex-wrap gap-1.5">
                {item.reasons.map((reason) => <span key={reason} className="rounded-full bg-action-soft px-2 py-0.5 text-xs font-semibold text-action-strong">{reason}</span>)}
              </p>
            </li>
          ))}
        </ul>
      )}
      {badReferences.length > 0 && (
        <ul className="grid gap-1 text-sm">
          {badReferences.map((ref) => <li key={ref.number}><span className="font-semibold">{ref.number}</span> yang dirujuk di Keterkaitan {REFERENCE_TEXT[ref.state]}.</li>)}
        </ul>
      )}
    </section>
  );
}
