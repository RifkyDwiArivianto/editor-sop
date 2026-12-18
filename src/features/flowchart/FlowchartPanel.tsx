"use client";

import { useMemo } from "react";
import { layout } from "@/domain/layout";
import type { Sop } from "@/domain/sop";
import FlowchartSvg from "./FlowchartSvg";

export default function FlowchartPanel({ sop, selectedId, onSelect }: { sop: Sop; selectedId: string | null; onSelect: (id: string) => void }) {
  const L = useMemo(() => layout(sop, { laneWidth: 220, tall: true }), [sop]);
  return (
    <section aria-label="Flowchart" className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pb-2">
        <h2 className="text-xl font-semibold">Flowchart</h2>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted" aria-label="Arti bentuk simbol">
          <li><span aria-hidden className="mr-1 inline-block h-2.5 w-4 rounded-full bg-ink align-middle" />Mulai/Selesai</li>
          <li><span aria-hidden className="mr-1 inline-block h-2.5 w-4 rounded-[2px] border border-ink bg-white align-middle" />Proses</li>
          <li><span aria-hidden className="mr-1 inline-block h-2.5 w-4 border border-decision bg-decision-soft align-middle" />Keputusan</li>
          <li><span aria-hidden className="mr-1 inline-block h-2.5 w-4 border border-doc bg-doc-soft align-middle" />Dokumen</li>
          <li><span aria-hidden className="mr-1 inline-block w-4 border-t-2 border-dashed border-ink align-middle" />Kembali ke langkah sebelumnya</li>
        </ul>
      </div>
      <div className="max-h-[calc(100vh-11rem)] overflow-auto border border-line-strong bg-surface" tabIndex={0} role="region" aria-label="Kanvas flowchart, dapat digulir">
        {sop.steps.length === 0 ? (
          <p className="p-6 text-muted">Belum ada langkah. Tambahkan langkah di tabel; flowchart tersusun otomatis.</p>
        ) : (
          <FlowchartSvg layout={L} steps={sop.steps} mode="text" fontSize={12.5} rowLines={false} selectedId={selectedId} onSelect={onSelect} ariaLabel={`Flowchart ${sop.meta.title || "SOP"} dengan ${sop.steps.length} langkah dan ${sop.actors.length} pelaksana`} />
        )}
      </div>
    </section>
  );
}
