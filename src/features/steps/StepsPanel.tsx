"use client";

import { useState } from "react";
import { useSopStore } from "@/store/sopStore";
import * as ops from "@/domain/ops";
import { STEP_TYPES, STEP_TYPE_LABEL, type Sop, type Step, type StepType } from "@/domain/sop";
import { truncate } from "@/domain/text";
import { cx } from "@/lib/files";

const TYPE_BAR: Record<StepType, string> = {
  start: "border-l-ink",
  end: "border-l-ink",
  process: "border-l-line-strong",
  decision: "border-l-decision",
  document: "border-l-doc",
};

function focusLater(id: string) {
  requestAnimationFrame(() => document.getElementById(`text-${id}`)?.focus());
}

export default function StepsPanel({ sop, selectedId, onSelect, readOnly = false }: { sop: Sop; selectedId: string | null; onSelect: (id: string | null) => void; readOnly?: boolean }) {
  const apply = useSopStore((s) => s.apply);

  const insert = (afterId: string | null, type: StepType) => {
    if (readOnly) return;
    const cur = useSopStore.getState().sop;
    if (!cur) return;
    const r = ops.addStep(cur, afterId, type);
    apply(() => r.sop);
    onSelect(r.id);
    focusLater(r.id);
  };
  /** Tombol di bawah daftar: sisipkan sebelum "Selesai" terakhir, bukan sesudahnya. */
  const append = (type: StepType) => {
    const last = [...sop.steps].reverse().find((s) => s.type !== "end");
    insert(type === "end" ? (sop.steps.at(-1)?.id ?? null) : (last?.id ?? sop.steps.at(-1)?.id ?? null), type);
  };
  const duplicate = (id: string) => {
    if (readOnly) return;
    const cur = useSopStore.getState().sop;
    if (!cur) return;
    const r = ops.duplicateStep(cur, id);
    apply(() => r.sop);
    onSelect(r.id);
    focusLater(r.id);
  };

  return (
    <section aria-label="Langkah SOP" className="min-w-0">
      {/* ---- pelaksana ---- */}
      <div className="pb-6">
        <h2 className="serif text-xl font-semibold">Pelaksana</h2>
        <p className="pb-2 text-xs text-muted">Satu pelaksana menjadi satu lajur di flowchart. Urutan di sini adalah urutan lajur dari kiri ke kanan.</p>
        <ul className="grid grid-cols-1 gap-2 @min-[600px]:grid-cols-2">
          {sop.actors.map((a, i) => (
            <li key={a.id} className="flex items-end gap-1">
              <div className="min-w-0 flex-1">
                <label className="label" htmlFor={`actor-${a.id}`}>Lajur {i + 1}</label>
                <input id={`actor-${a.id}`} className="field" value={a.name} readOnly={readOnly} onChange={(e) => apply((s) => ops.renameActor(s, a.id, e.target.value))} />
              </div>
              <button className="btn btn-icon" aria-label={`Geser lajur ${a.name || i + 1} ke kiri`} title="Geser ke kiri" disabled={readOnly || i === 0} onClick={() => apply((s) => ops.moveActor(s, a.id, -1))}>‹</button>
              <button className="btn btn-icon" aria-label={`Geser lajur ${a.name || i + 1} ke kanan`} title="Geser ke kanan" disabled={readOnly || i === sop.actors.length - 1} onClick={() => apply((s) => ops.moveActor(s, a.id, 1))}>›</button>
              <button className="btn btn-icon btn-danger" aria-label={`Hapus pelaksana ${a.name || i + 1}`} title="Hapus pelaksana (langkahnya dipindah ke lajur sebelah)" disabled={readOnly || sop.actors.length <= 1} onClick={() => {
                const used = sop.steps.some((step) => step.actorId === a.id);
                if (!used || window.confirm(`Pelaksana ini masih dipakai di langkah. Hapus dan pindahkan langkahnya ke lajur lain?`)) apply((s) => ops.removeActor(s, a.id));
              }}>×</button>
            </li>
          ))}
        </ul>
        <button className="btn mt-3" disabled={readOnly} onClick={() => apply(ops.addActor)}>Tambah pelaksana</button>
      </div>

      {/* ---- langkah ---- */}
      <h2 className="serif text-xl font-semibold">Langkah</h2>
      <p className="pb-2 text-xs text-muted">Tulis uraian tiap langkah; flowchart mengikuti. Klik sebuah langkah untuk membuka pengaturannya. Langkah yang disisipkan tersambung otomatis di antara dua langkah.</p>
      <ol aria-label="Daftar langkah" className="border-t border-ink">
        {sop.steps.map((s, i) => (
          <StepRow key={s.id} sop={sop} step={s} index={i} selected={selectedId === s.id} onSelect={onSelect} onInsert={insert} onDuplicate={duplicate} readOnly={readOnly} />
        ))}
      </ol>
      {sop.steps.length === 0 && <p className="py-6 text-muted">Belum ada langkah. Mulai dengan menambahkan langkah pertama.</p>}

      <div className="flex flex-wrap items-center gap-2 pt-4" role="group" aria-label="Tambah langkah di akhir">
        <span className="text-xs text-muted">Tambah langkah:</span>
        {(["process", "decision", "document", "end"] as StepType[]).map((t) => (
          <button key={t} className="btn" disabled={readOnly} onClick={() => append(t)}>{STEP_TYPE_LABEL[t]}</button>
        ))}
      </div>
    </section>
  );
}

/** Kolom Mutu baku di dokumen: Kelengkapan, Waktu, Output, Keterangan. Waktu hanya untuk Proses dan Keputusan. */
const MUTU = [["completeness", "Kelengkapan"], ["output", "Output"], ["note", "Keterangan"]] as const;

function StepRow({ sop, step: s, index, selected, onSelect, onInsert, onDuplicate, readOnly }: {
  sop: Sop; step: Step; index: number; selected: boolean;
  onSelect: (id: string | null) => void;
  onInsert: (afterId: string, type: StepType) => void;
  onDuplicate: (id: string) => void;
  readOnly: boolean;
}) {
  const apply = useSopStore((st) => st.apply);
  const n = index + 1;
  const targets = sop.steps.map((t, i) => ({ id: t.id, label: `${i + 1}. ${truncate(t.text || STEP_TYPE_LABEL[t.type], 36)}` })).filter((t) => t.id !== s.id);
  const patch = (p: Parameters<typeof ops.updateStep>[2]) => apply((cur) => ops.updateStep(cur, s.id, p));
  const actorName = sop.actors.find((a) => a.id === s.actorId)?.name || "pelaksana belum bernama";
  const needsDuration = s.type === "process" || s.type === "decision";
  const durationMissing = needsDuration && (s.duration ?? "").trim() === "";
  const filledMutu = MUTU.filter(([k]) => (s[k] ?? "").trim() !== "").length + (needsDuration && !durationMissing ? 1 : 0);
  /* dibuka sendiri hanya sekali (bila sudah ada isi, atau Waktu wajib tapi masih kosong); selanjutnya mengikuti pilihan pengguna */
  const [mutuOpen, setMutuOpen] = useState(filledMutu > 0 || durationMissing);
  const numberOf = (id: string) => sop.steps.findIndex((t) => t.id === id) + 1;
  const nextText = s.type === "end" ? "akhir alur" : s.next.length === 0 ? "belum tersambung" : s.next.map((b) => `${b.label ? `${b.label}: ` : ""}${b.to ? numberOf(b.to) : "?"}`).join(", ");

  const targetSelect = ({ value, onChange, id, label }: { value: string; onChange: (v: string) => void; id: string; label: string }) => (
    <div className="min-w-0">
      <label className="label" htmlFor={id}>{label}</label>
      <select id={id} className="field" value={value} disabled={readOnly} onChange={(e) => onChange(e.target.value)}>
        <option value="">{value === "" && s.type === "decision" ? "Belum dipilih" : "Tidak ada"}</option>
        {targets.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
    </div>
  );

  return (
    <li id={`step-${s.id}`} aria-label={`Langkah ${n}`} onFocusCapture={() => onSelect(s.id)} onClick={() => onSelect(s.id)}
      className={cx("grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 border-b border-l-4 border-b-line py-3 pr-2 pl-3 hover:bg-action-soft/60", TYPE_BAR[s.type], selected && "bg-action-soft")}>
      <div className="w-7 pt-6 text-center">
        <div className="serif text-xl font-semibold leading-none">{n}</div>
        <span aria-hidden className={cx("mt-1 inline-block text-xs text-muted transition-transform", selected && "rotate-180")}>▾</span>
      </div>
      <div className="grid min-w-0 gap-3">
        {/* selalu tampil: uraian, supaya mengetik langkah tetap cepat */}
        <div className="min-w-0">
          <label className="label" htmlFor={`text-${s.id}`}>Uraian kegiatan</label>
          <textarea id={`text-${s.id}`} className="field" rows={selected ? 2 : 1} value={s.text} placeholder="Tulis kegiatan yang dilakukan" readOnly={readOnly} onChange={(e) => patch({ text: e.target.value })} />
          {!selected && (
            <p className="mt-1 truncate text-xs text-muted">{STEP_TYPE_LABEL[s.type]} · {actorName} · lanjut: {nextText}{durationMissing ? " · Waktu belum diisi" : filledMutu > 0 ? ` · ${filledMutu} mutu baku terisi` : ""}</p>
          )}
        </div>

        {/* selalu tampil: pelaksana. Waktu (SLA) ada di Mutu baku, sama seperti kolom di tabel pratinjau */}
        <div className="min-w-0">
          <label className="label" htmlFor={`actor-sel-${s.id}`}>Pelaksana</label>
          <select id={`actor-sel-${s.id}`} className="field" value={s.actorId} disabled={readOnly} onChange={(e) => patch({ actorId: e.target.value })}>
            {sop.actors.map((a, i) => <option key={a.id} value={a.id}>{a.name || `Lajur ${i + 1}`}</option>)}
          </select>
        </div>

        {selected && (
          <>
            <div className="grid grid-cols-1 gap-3 @min-[520px]:grid-cols-[150px_minmax(0,1fr)]">
              <div>
                <label className="label" htmlFor={`type-${s.id}`}>Tipe</label>
                <select id={`type-${s.id}`} className="field" value={s.type} disabled={readOnly} onChange={(e) => apply((cur) => ops.changeStepType(cur, s.id, e.target.value as StepType))}>
                  {STEP_TYPES.map((t) => <option key={t} value={t}>{STEP_TYPE_LABEL[t]}</option>)}
                </select>
              </div>
              {s.type === "end" ? (
                <p className="self-end pb-1.5 text-xs text-muted">Langkah Selesai tidak punya langkah berikutnya.</p>
              ) : s.type !== "decision" ? (
                targetSelect({ id: `next-${s.id}`, label: "Lanjut ke", value: s.next[0]?.to ?? "", onChange: (v) => apply((cur) => ops.setNext(cur, s.id, v)) })
              ) : <div />}
            </div>

            {s.type !== "start" && s.type !== "end" && (
              <div className="min-w-0">
                <label className="label" htmlFor={`label-${s.id}`}>Teks pada simbol (singkat)</label>
                <input id={`label-${s.id}`} className="field" value={s.label ?? ""} placeholder="Kosong = memakai uraian kegiatan" maxLength={40} readOnly={readOnly} onChange={(e) => patch({ label: e.target.value })} />
              </div>
            )}

            {s.type === "decision" && (
              <fieldset className="grid gap-2 rounded-md border border-decision/40 bg-decision-soft/50 p-3">
                <legend className="px-1 text-xs font-semibold text-decision">Cabang keputusan (minimal dua, masing-masing berlabel)</legend>
                {s.next.map((b, i) => (
                  <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 @min-[520px]:grid-cols-[130px_minmax(0,1fr)_auto]">
                    <div>
                      <label className="label" htmlFor={`bl-${s.id}-${i}`}>Label cabang {i + 1}</label>
                      <input id={`bl-${s.id}-${i}`} className="field" value={b.label ?? ""} placeholder="Ya / Tidak" readOnly={readOnly} onChange={(e) => apply((cur) => ops.setBranch(cur, s.id, i, { label: e.target.value }))} />
                    </div>
                    <div className="order-last col-span-2 @min-[520px]:order-none @min-[520px]:col-span-1">
                      {targetSelect({ id: `bt-${s.id}-${i}`, label: `Cabang ${i + 1} lanjut ke`, value: b.to, onChange: (v) => apply((cur) => ops.setBranch(cur, s.id, i, { to: v })) })}
                    </div>
                    <button className="btn btn-icon btn-danger" aria-label={`Hapus cabang ${i + 1}`} title="Hapus cabang" disabled={readOnly || s.next.length <= 2} onClick={() => apply((cur) => ops.removeBranch(cur, s.id, i))}>×</button>
                  </div>
                ))}
                <div><button className="btn" disabled={readOnly} onClick={() => apply((cur) => ops.addBranch(cur, s.id))}>Tambah cabang</button></div>
              </fieldset>
            )}

            <details open={mutuOpen} onToggle={(e) => setMutuOpen(e.currentTarget.open)} className="rounded-md border border-line bg-surface/70 px-3 py-2">
              <summary className={cx("cursor-pointer text-xs font-semibold", durationMissing ? "text-danger" : "text-muted")}>
                Mutu baku dan keterangan{durationMissing ? " (Waktu wajib diisi)" : filledMutu > 0 ? ` (${filledMutu} terisi)` : " (opsional)"}
              </summary>
              <div className={cx("mt-3 grid grid-cols-2 gap-3", needsDuration ? "@min-[1400px]:grid-cols-4" : "@min-[1400px]:grid-cols-3")}>
                {needsDuration && (
                  <div className="min-w-0">
                    <label className="label" htmlFor={`duration-${s.id}`}>Waktu</label>
                    <input id={`duration-${s.id}`} className="field" value={s.duration ?? ""} placeholder="mis. 5 menit" readOnly={readOnly} required aria-invalid={durationMissing || undefined} onChange={(e) => patch({ duration: e.target.value })} />
                  </div>
                )}
                {MUTU.map(([k, lbl]) => (
                  <div key={k} className="min-w-0">
                    <label className="label" htmlFor={`${k}-${s.id}`}>{lbl}</label>
                    <input id={`${k}-${s.id}`} className="field" value={s[k] ?? ""} readOnly={readOnly} onChange={(e) => patch({ [k]: e.target.value })} />
                  </div>
                ))}
              </div>
              <label className="mt-3 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={s.controlPoint ?? false} disabled={readOnly} onChange={(e) => patch({ controlPoint: e.target.checked })} />
                Titik kontrol (langkah pemeriksaan atau persetujuan)
              </label>
              {sop.relatedDocs.length > 0 && (
                <div className="mt-3">
                  <label className="label" htmlFor={`related-docs-${s.id}`}>Dokumen terkait</label>
                  <select id={`related-docs-${s.id}`} className="field" multiple value={s.relatedDocIds ?? []} disabled={readOnly} onChange={(e) => patch({ relatedDocIds: Array.from(e.currentTarget.selectedOptions, (option) => option.value) })}>
                    {sop.relatedDocs.map((doc) => <option key={doc.id} value={doc.id}>{doc.name || "Tanpa nama"}{doc.code ? ` · ${doc.code}` : ""}</option>)}
                  </select>
                </div>
              )}
            </details>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`Aksi langkah ${n}`}>
              <button className="btn" disabled={readOnly || index === 0} onClick={() => apply((cur) => ops.moveStep(cur, s.id, -1))}>Naikkan</button>
              <button className="btn" disabled={readOnly || index === sop.steps.length - 1} onClick={() => apply((cur) => ops.moveStep(cur, s.id, 1))}>Turunkan</button>
              <button className="btn" disabled={readOnly} onClick={() => onInsert(s.id, "process")}>Sisipkan setelahnya</button>
              <button className="btn" disabled={readOnly} onClick={() => onDuplicate(s.id)}>Duplikat</button>
              <span className="flex-1" />
              <button className="btn btn-danger" disabled={readOnly} onClick={() => apply((cur) => ops.removeStep(cur, s.id))}>Hapus</button>
            </div>
          </>
        )}
      </div>
    </li>
  );
}
