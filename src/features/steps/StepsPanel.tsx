"use client";

import { useState } from "react";
import ConfirmDialog from "../editor/ConfirmDialog";
import { IconChevron, IconClose } from "../editor/icons";
import { showToast } from "../editor/toast";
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

/** Ikon bentuk simbol flowchart, supaya jenis langkah terbaca tanpa membuka pengaturan. */
function ShapeIcon({ type }: { type: StepType }) {
  const common = { width: 18, height: 18, viewBox: "0 0 18 18", fill: "none", stroke: "currentColor", strokeWidth: 1.5, "aria-hidden": true } as const;
  return (
    <svg {...common}>
      {type === "start" || type === "end" ? (
        <rect x="2" y="5" width="14" height="8" rx="4" fill={type === "start" ? "currentColor" : "none"} />
      ) : type === "decision" ? (
        <path d="M9 2l7 7-7 7-7-7z" />
      ) : type === "document" ? (
        <path d="M3 3h12v9.5c-2 1.8-4 1.8-6 0s-4-1.8-6 0z" />
      ) : (
        <rect x="2" y="4.5" width="14" height="9" rx="1" />
      )}
    </svg>
  );
}

export default function StepsPanel({ sop, selectedId, onSelect, readOnly = false }: { sop: Sop; selectedId: string | null; onSelect: (id: string | null) => void; readOnly?: boolean }) {
  const apply = useSopStore((s) => s.apply);
  const [announce, setAnnounce] = useState("");
  const [confirmActor, setConfirmActor] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string | null; over: string | null; after: boolean }>({ id: null, over: null, after: false });

  /** Urungkan hanya bila tidak ada perubahan lain sesudahnya; selain itu arahkan ke Ctrl+Z. */
  const toastUndo = (text: string, after: Sop) => {
    showToast({
      text,
      actionLabel: "Urungkan",
      onAction: () => {
        if (useSopStore.getState().sop === after) useSopStore.temporal.getState().undo();
        else showToast({ text: "Sudah ada perubahan sesudahnya. Gunakan Ctrl+Z untuk mengurungkan bertahap." });
      },
    });
  };

  const removeStepWithUndo = (id: string) => {
    if (readOnly) return;
    const cur = useSopStore.getState().sop;
    if (!cur) return;
    const i = cur.steps.findIndex((x) => x.id === id);
    if (i < 0) return;
    apply((c) => ops.removeStep(c, id));
    onSelect(null);
    const after = useSopStore.getState().sop;
    if (after) toastUndo(`Langkah ${i + 1} dihapus.`, after);
  };

  const moveBy = (id: string, dir: -1 | 1) => {
    if (readOnly) return;
    const cur = useSopStore.getState().sop;
    if (!cur) return;
    const i = cur.steps.findIndex((x) => x.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= cur.steps.length) return;
    apply((c) => ops.moveStep(c, id, dir));
    setAnnounce(`Langkah dipindah ke posisi ${j + 1} dari ${cur.steps.length}.`);
  };

  const dropOn = (targetId: string, after: boolean) => {
    const cur = useSopStore.getState().sop;
    const dragId = drag.id;
    setDrag({ id: null, over: null, after: false });
    if (!cur || !dragId || dragId === targetId || readOnly) return;
    const from = cur.steps.findIndex((x) => x.id === dragId);
    const t = cur.steps.findIndex((x) => x.id === targetId);
    const ins = t + (after ? 1 : 0);
    const to = from < ins ? ins - 1 : ins;
    apply((c) => ops.moveStepTo(c, dragId, to));
    setAnnounce(`Langkah dipindah ke posisi ${to + 1} dari ${cur.steps.length}.`);
  };

  const askRemoveActor = (id: string) => {
    if (sop.steps.some((st) => st.actorId === id)) setConfirmActor(id);
    else doRemoveActor(id);
  };
  const doRemoveActor = (id: string) => {
    setConfirmActor(null);
    apply((c) => ops.removeActor(c, id));
    const after = useSopStore.getState().sop;
    if (after) toastUndo("Pelaksana dihapus.", after);
  };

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
        <h2 className="text-xl font-semibold">Pelaksana</h2>
        <p className="pb-2 text-xs text-muted">Satu pelaksana menjadi satu lajur di flowchart. Urutan di sini adalah urutan lajur dari kiri ke kanan.</p>
        <ul className="grid grid-cols-1 gap-2 @min-[600px]:grid-cols-2">
          {sop.actors.map((a, i) => (
            <li key={a.id} className="flex items-end gap-1">
              <div className="min-w-0 flex-1">
                <label className="label" htmlFor={`actor-${a.id}`}>Lajur {i + 1}</label>
                <input id={`actor-${a.id}`} className="field" value={a.name} readOnly={readOnly} onChange={(e) => apply((s) => ops.renameActor(s, a.id, e.target.value))} />
              </div>
              <button className="btn btn-icon" aria-label={`Geser lajur ${a.name || i + 1} ke kiri`} title="Geser ke kiri" disabled={readOnly || i === 0} onClick={() => apply((s) => ops.moveActor(s, a.id, -1))}><IconChevron dir="left" /></button>
              <button className="btn btn-icon" aria-label={`Geser lajur ${a.name || i + 1} ke kanan`} title="Geser ke kanan" disabled={readOnly || i === sop.actors.length - 1} onClick={() => apply((s) => ops.moveActor(s, a.id, 1))}><IconChevron dir="right" /></button>
              <button className="btn btn-icon btn-danger" aria-label={`Hapus pelaksana ${a.name || i + 1}`} title="Hapus pelaksana (langkahnya dipindah ke lajur sebelah)" disabled={readOnly || sop.actors.length <= 1} onClick={() => askRemoveActor(a.id)}><IconClose /></button>
            </li>
          ))}
        </ul>
        <button className="btn mt-3" disabled={readOnly} onClick={() => apply(ops.addActor)}>Tambah pelaksana</button>
      </div>

      {/* ---- langkah ---- */}
      <h2 className="text-xl font-semibold">Langkah</h2>
      <p className="pb-2 text-xs text-muted">Tulis uraian tiap langkah; flowchart mengikuti. Enter menambah langkah di bawahnya, Alt+↑/↓ memindahkan, atau seret gagangnya. Langkah yang disisipkan tersambung otomatis di antara dua langkah.</p>
      <ol aria-label="Daftar langkah" className="border-t border-ink">
        {sop.steps.map((s, i) => (
          <StepRow key={s.id} sop={sop} step={s} index={i} selected={selectedId === s.id} onSelect={onSelect} onInsert={insert} onDuplicate={duplicate} onRemove={removeStepWithUndo} onMove={moveBy} drag={drag} setDrag={setDrag} onDrop={dropOn} readOnly={readOnly} />
        ))}
      </ol>
      {sop.steps.length === 0 && (
        <div className="grid justify-items-start gap-2 py-6">
          <p className="text-muted">Belum ada langkah. Contoh: &ldquo;Pemohon mengisi formulir pengajuan&rdquo;.</p>
          <button className="btn btn-primary" disabled={readOnly} onClick={() => append("process")}>Tambah langkah pertama</button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-4" role="group" aria-label="Tambah langkah di akhir">
        <span className="text-xs text-muted">Tambah langkah:</span>
        {(["process", "decision", "document", "end"] as StepType[]).map((t) => (
          <button key={t} className="btn" disabled={readOnly} onClick={() => append(t)}>{STEP_TYPE_LABEL[t]}</button>
        ))}
      </div>
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>
      <ConfirmDialog
        open={confirmActor !== null}
        title={`Hapus pelaksana “${sop.actors.find((a) => a.id === confirmActor)?.name || "tanpa nama"}”?`}
        confirmLabel="Hapus pelaksana"
        onConfirm={() => confirmActor && doRemoveActor(confirmActor)}
        onCancel={() => setConfirmActor(null)}
      >
        Pelaksana ini dipakai di {sop.steps.filter((st) => st.actorId === confirmActor).length} langkah. Langkah tersebut dipindah ke lajur sebelahnya. Anda bisa mengurungkan lewat Ctrl+Z.
      </ConfirmDialog>
    </section>
  );
}

/** Kolom Mutu baku di dokumen: Kelengkapan, Waktu, Output, Keterangan. Waktu hanya untuk Proses dan Keputusan. */
const MUTU = [["completeness", "Kelengkapan"], ["output", "Output"], ["note", "Keterangan"]] as const;

function StepRow({ sop, step: s, index, selected, onSelect, onInsert, onDuplicate, onRemove, onMove, drag, setDrag, onDrop, readOnly }: {
  sop: Sop; step: Step; index: number; selected: boolean;
  onSelect: (id: string | null) => void;
  onInsert: (afterId: string, type: StepType) => void;
  onDuplicate: (id: string) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  drag: { id: string | null; over: string | null; after: boolean };
  setDrag: (d: { id: string | null; over: string | null; after: boolean }) => void;
  onDrop: (targetId: string, after: boolean) => void;
  readOnly: boolean;
}) {
  const apply = useSopStore((st) => st.apply);
  const n = index + 1;
  const targets = sop.steps.map((t, i) => ({ id: t.id, label: `${i + 1}. ${truncate(t.text || STEP_TYPE_LABEL[t.type], 36)}` })).filter((t) => t.id !== s.id);
  const patch = (p: Parameters<typeof ops.updateStep>[2]) => apply((cur) => ops.updateStep(cur, s.id, p));
  const needsDuration = s.type === "process" || s.type === "decision";
  const durationMissing = needsDuration && (s.duration ?? "").trim() === "";
  const filledMutu = MUTU.filter(([k]) => (s[k] ?? "").trim() !== "").length;
  const [mutuOpen, setMutuOpen] = useState(filledMutu > 0);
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

  const onTextKey = (e: React.KeyboardEvent) => {
    if (readOnly || e.nativeEvent.isComposing) return;
    if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      onMove(s.id, e.key === "ArrowUp" ? -1 : 1);
      focusLater(s.id);
    } else if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      if (s.type !== "end") onInsert(s.id, "process");
    }
  };

  const dropClass = drag.over === s.id && drag.id !== s.id ? (drag.after ? "step-drop-after" : "step-drop-before") : "";

  return (
    <li id={`step-${s.id}`} aria-label={`Langkah ${n}`} onFocusCapture={() => onSelect(s.id)} onClick={() => onSelect(s.id)}
      onDragOver={(e) => {
        if (!drag.id) return;
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        const after = e.clientY > r.top + r.height / 2;
        if (drag.over !== s.id || drag.after !== after) setDrag({ ...drag, over: s.id, after });
      }}
      onDrop={(e) => {
        if (!drag.id) return;
        e.preventDefault();
        onDrop(s.id, drag.after);
      }}
      className={cx("group relative grid gap-y-2 border-b border-l-4 border-b-line py-2 pr-2 pl-1 hover:bg-action-soft/60", TYPE_BAR[s.type], selected && "bg-action-soft", drag.id === s.id && "opacity-50", dropClass)}>
      {/* baris ringkas: gagang, nomor, bentuk, uraian, pelaksana, waktu */}
      <div className="flex flex-wrap items-start gap-x-2 gap-y-2">
        <button type="button" className="btn btn-quiet h-8 min-h-0 w-6 cursor-grab px-0 text-muted no-underline" draggable={!readOnly} disabled={readOnly}
          aria-label={`Pindahkan langkah ${n}. Seret, atau tekan Alt+Panah atas atau bawah.`} title="Seret untuk mengurutkan (Alt+↑/↓)"
          onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", s.id); setDrag({ id: s.id, over: null, after: false }); }}
          onDragEnd={() => setDrag({ id: null, over: null, after: false })}
          onKeyDown={(e) => { if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); onMove(s.id, e.key === "ArrowUp" ? -1 : 1); } }}>
          <svg width="12" height="16" viewBox="0 0 12 16" fill="currentColor" aria-hidden><circle cx="3" cy="3" r="1.4" /><circle cx="9" cy="3" r="1.4" /><circle cx="3" cy="8" r="1.4" /><circle cx="9" cy="8" r="1.4" /><circle cx="3" cy="13" r="1.4" /><circle cx="9" cy="13" r="1.4" /></svg>
        </button>
        <div className="w-6 shrink-0 pt-1 text-center text-lg font-semibold leading-6">{n}</div>
        <span className="mt-1.5 shrink-0 text-muted" role="img" aria-label={STEP_TYPE_LABEL[s.type]} title={STEP_TYPE_LABEL[s.type]}><ShapeIcon type={s.type} /></span>
        <div className="min-w-[12rem] flex-1">
          <label className="sr-only" htmlFor={`text-${s.id}`}>{`Uraian langkah ${n}`}</label>
          <textarea id={`text-${s.id}`} className="field autogrow" rows={1} value={s.text} placeholder="Tulis kegiatan yang dilakukan, lalu Enter" readOnly={readOnly} onKeyDown={onTextKey} onChange={(e) => patch({ text: e.target.value })} />
          {!selected && <p className="mt-1 truncate text-xs text-muted">{STEP_TYPE_LABEL[s.type]} · lanjut: {nextText}{filledMutu > 0 ? ` · ${filledMutu} mutu baku terisi` : ""}</p>}
        </div>
        <div className="w-[9.5rem] shrink-0">
          <label className="sr-only" htmlFor={`actor-sel-${s.id}`}>{`Pelaksana langkah ${n}`}</label>
          <select id={`actor-sel-${s.id}`} className="field" value={s.actorId} disabled={readOnly} onChange={(e) => patch({ actorId: e.target.value })}>
            {sop.actors.map((a, i) => <option key={a.id} value={a.id}>{a.name || `Lajur ${i + 1}`}</option>)}
          </select>
        </div>
        {needsDuration && (
          <div className="w-[6.5rem] shrink-0">
            <label className="sr-only" htmlFor={`duration-${s.id}`}>{`Waktu langkah ${n} (wajib)`}</label>
            <input id={`duration-${s.id}`} className="field" value={s.duration ?? ""} placeholder="Waktu" title="Waktu (wajib), mis. 5 menit" readOnly={readOnly} required aria-invalid={durationMissing || undefined}
              style={durationMissing ? { borderColor: "var(--color-danger)" } : undefined} onChange={(e) => patch({ duration: e.target.value })} />
          </div>
        )}
        <button type="button" className="btn btn-icon btn-quiet h-8 min-h-0 w-8 no-underline" aria-expanded={selected} aria-label={selected ? `Tutup pengaturan langkah ${n}` : `Buka pengaturan langkah ${n}`}
          onClick={(e) => { e.stopPropagation(); onSelect(selected ? null : s.id); }}>
          <IconChevron dir={selected ? "down" : "right"} />
        </button>
      </div>

      {selected && (
        <div className="grid min-w-0 gap-3 pr-1 pl-9">
          <div className="grid grid-cols-1 gap-3 @min-[520px]:grid-cols-[150px_minmax(0,1fr)]">
            <div>
              <label className="label" htmlFor={`type-${s.id}`}>Jenis langkah</label>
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
                  <button className="btn btn-icon btn-danger" aria-label={`Hapus cabang ${i + 1}`} title="Hapus cabang" disabled={readOnly || s.next.length <= 2} onClick={() => apply((cur) => ops.removeBranch(cur, s.id, i))}><IconClose /></button>
                </div>
              ))}
              <div><button className="btn" disabled={readOnly} onClick={() => apply((cur) => ops.addBranch(cur, s.id))}>Tambah cabang</button></div>
            </fieldset>
          )}

          <details open={mutuOpen} onToggle={(e) => setMutuOpen(e.currentTarget.open)} className="rounded-md border border-line bg-surface/70 px-3 py-2">
            <summary className="cursor-pointer text-xs font-semibold text-muted">
              Mutu baku dan keterangan{filledMutu > 0 ? ` (${filledMutu} terisi)` : " (opsional)"}
            </summary>
            <div className="mt-3 grid grid-cols-1 gap-3 @min-[520px]:grid-cols-3">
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
              <fieldset className="mt-3 grid gap-1">
                <legend className="label">Dokumen terkait</legend>
                {sop.relatedDocs.map((doc) => {
                  const checked = (s.relatedDocIds ?? []).includes(doc.id);
                  return (
                    <label key={doc.id} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={checked} disabled={readOnly}
                        onChange={(e) => patch({ relatedDocIds: e.target.checked ? [...(s.relatedDocIds ?? []), doc.id] : (s.relatedDocIds ?? []).filter((x) => x !== doc.id) })} />
                      {doc.name || "Tanpa nama"}{doc.code ? ` · ${doc.code}` : ""}
                    </label>
                  );
                })}
              </fieldset>
            )}
          </details>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`Aksi langkah ${n}`}>
            <button className="btn" disabled={readOnly || index === 0} onClick={() => onMove(s.id, -1)}>Naikkan</button>
            <button className="btn" disabled={readOnly || index === sop.steps.length - 1} onClick={() => onMove(s.id, 1)}>Turunkan</button>
            <button className="btn" disabled={readOnly} onClick={() => onDuplicate(s.id)}>Duplikat</button>
            <span className="flex-1" />
            <button className="btn btn-danger" disabled={readOnly} onClick={() => onRemove(s.id)}>Hapus langkah</button>
          </div>
        </div>
      )}

      {/* sisipkan di antara dua langkah: muncul saat hover atau fokus */}
      {!readOnly && (
        <button type="button" className="btn absolute -bottom-3 left-1/2 z-10 h-6 min-h-0 -translate-x-1/2 gap-1 px-2 text-xs opacity-0 shadow-sm transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 focus:opacity-100 motion-reduce:transition-none"
          aria-label={`Sisipkan langkah setelah langkah ${n}`} onClick={(e) => { e.stopPropagation(); onInsert(s.id, "process"); }}>
          + Sisipkan
        </button>
      )}

    </li>
  );
}
