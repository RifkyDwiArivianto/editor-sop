import { uid, type Sop, type SopMeta, type SopView, type Step, type StepType } from "./sop";

type TextPatch = Partial<Pick<Step, "text" | "label" | "actorId" | "completeness" | "duration" | "output" | "note" | "controlPoint" | "relatedDocIds">>;

const mapStep = (sop: Sop, id: string, fn: (s: Step) => Step): Sop => ({
  ...sop,
  steps: sop.steps.map((s) => (s.id === id ? fn(s) : s)),
});

function swap<T>(arr: T[], i: number, j: number): T[] {
  if (i < 0 || j < 0 || i >= arr.length || j >= arr.length) return arr;
  const copy = [...arr];
  [copy[i], copy[j]] = [copy[j], copy[i]];
  return copy;
}

/** Ubah sebagian pengaturan tampilan dokumen; bagian `show` digabung, bukan diganti. */
export const updateView = (sop: Sop, patch: SopView): Sop => ({ ...sop, view: { ...sop.view, ...patch, show: { ...sop.view?.show, ...patch.show } } });
export const resetView = (sop: Sop): Sop => {
  const { view: _view, ...rest } = sop;
  void _view;
  return rest;
};

export const updateMeta = (sop: Sop, patch: Partial<SopMeta>): Sop => ({ ...sop, meta: { ...sop.meta, ...patch } });

/* ---------- pelaksana ---------- */

export const addActor = (sop: Sop): Sop => ({
  ...sop,
  actors: [...sop.actors, { id: uid("a"), name: `Pelaksana ${sop.actors.length + 1}` }],
});

export const renameActor = (sop: Sop, id: string, name: string): Sop => ({
  ...sop,
  actors: sop.actors.map((a) => (a.id === id ? { ...a, name } : a)),
});

export function moveActor(sop: Sop, id: string, dir: -1 | 1): Sop {
  const i = sop.actors.findIndex((a) => a.id === id);
  return { ...sop, actors: swap(sop.actors, i, i + dir) };
}

/** Menghapus pelaksana; langkahnya dipindah ke pelaksana tetangga. Minimal satu pelaksana tersisa. */
export function removeActor(sop: Sop, id: string): Sop {
  if (sop.actors.length <= 1) return sop;
  const i = sop.actors.findIndex((a) => a.id === id);
  if (i < 0) return sop;
  const fallback = sop.actors[i > 0 ? i - 1 : 1].id;
  return {
    ...sop,
    actors: sop.actors.filter((a) => a.id !== id),
    steps: sop.steps.map((s) => (s.actorId === id ? { ...s, actorId: fallback } : s)),
  };
}

/* ---------- langkah ---------- */

export function blankStep(type: StepType, actorId: string): Step {
  return {
    id: uid("s"),
    type,
    text: type === "start" ? "Mulai" : type === "end" ? "Selesai" : "",
    actorId,
    next: type === "decision" ? [{ to: "", label: "Ya" }, { to: "", label: "Tidak" }] : [],
  };
}

/**
 * Menyisipkan langkah baru setelah `afterId` (atau di akhir bila null).
 * Bila langkah acuan punya satu tujuan, langkah baru disambung di tengahnya (acuan -> baru -> tujuan lama).
 * Bila acuan adalah keputusan, cabang pertama yang masih kosong diarahkan ke langkah baru.
 */
export function addStep(sop: Sop, afterId: string | null, type: StepType = "process"): { sop: Sop; id: string } {
  const ref = afterId ? sop.steps.find((s) => s.id === afterId) : undefined;
  const created = blankStep(type, ref?.actorId ?? sop.actors[0].id);
  let refUpdated: Step | undefined;

  if (ref && ref.type !== "end") {
    if (ref.type === "decision") {
      const i = ref.next.findIndex((n) => !n.to);
      if (i >= 0) refUpdated = { ...ref, next: ref.next.map((n, k) => (k === i ? { ...n, to: created.id } : n)) };
    } else if (ref.next.length === 0) {
      refUpdated = { ...ref, next: [{ to: created.id }] };
    } else if (ref.next.length === 1 && ref.next[0].to && type !== "end") {
      const old = ref.next[0].to;
      created.next = type === "decision" ? [{ to: old, label: "Ya" }, { to: "", label: "Tidak" }] : [{ to: old }];
      refUpdated = { ...ref, next: [{ to: created.id }] };
    }
  }

  const steps = sop.steps.map((s) => (refUpdated && s.id === refUpdated.id ? refUpdated : s));
  const at = ref ? steps.findIndex((s) => s.id === ref.id) + 1 : steps.length;
  steps.splice(at, 0, created);
  return { sop: { ...sop, steps }, id: created.id };
}

export const updateStep = (sop: Sop, id: string, patch: TextPatch): Sop => mapStep(sop, id, (s) => ({ ...s, ...patch }));

export function changeStepType(sop: Sop, id: string, type: StepType): Sop {
  return mapStep(sop, id, (s) => {
    let next = s.next;
    if (type === "end") next = [];
    else if (type === "decision") {
      next = s.next.map((n, i) => ({ to: n.to, label: n.label ?? (i === 0 ? "Ya" : i === 1 ? "Tidak" : "") }));
      while (next.length < 2) next.push({ to: "", label: next.length === 0 ? "Ya" : "Tidak" });
    } else next = s.next.slice(0, 1).map((n) => ({ to: n.to }));
    return { ...s, type, next };
  });
}

export const setNext = (sop: Sop, id: string, to: string): Sop =>
  mapStep(sop, id, (s) => ({ ...s, next: to ? [{ to }] : [] }));

export const setBranch = (sop: Sop, id: string, index: number, patch: { to?: string; label?: string }): Sop =>
  mapStep(sop, id, (s) => ({ ...s, next: s.next.map((n, i) => (i === index ? { ...n, ...patch } : n)) }));

export const addBranch = (sop: Sop, id: string): Sop =>
  mapStep(sop, id, (s) => ({ ...s, next: [...s.next, { to: "", label: "" }] }));

/** Keputusan wajib punya minimal dua cabang. */
export const removeBranch = (sop: Sop, id: string, index: number): Sop =>
  mapStep(sop, id, (s) => (s.next.length <= 2 ? s : { ...s, next: s.next.filter((_, i) => i !== index) }));

export function moveStep(sop: Sop, id: string, dir: -1 | 1): Sop {
  const i = sop.steps.findIndex((s) => s.id === id);
  return { ...sop, steps: swap(sop.steps, i, i + dir) };
}

/** Memindahkan langkah ke posisi akhir `toIndex` (0 = paling atas). Dipakai seret-dan-lepas. */
export function moveStepTo(sop: Sop, id: string, toIndex: number): Sop {
  const from = sop.steps.findIndex((s) => s.id === id);
  if (from < 0) return sop;
  const to = Math.max(0, Math.min(sop.steps.length - 1, toIndex));
  if (to === from) return sop;
  const steps = [...sop.steps];
  const [moved] = steps.splice(from, 1);
  steps.splice(to, 0, moved);
  return { ...sop, steps };
}

export function duplicateStep(sop: Sop, id: string): { sop: Sop; id: string } {
  const i = sop.steps.findIndex((s) => s.id === id);
  if (i < 0) return { sop, id };
  const src = sop.steps[i];
  const copy: Step = {
    ...src,
    id: uid("s"),
    layoutOffset: undefined,
    next: src.type === "decision" ? src.next.map((n) => ({ to: "", label: n.label })) : [],
  };
  const steps = [...sop.steps];
  steps.splice(i + 1, 0, copy);
  return { sop: { ...sop, steps }, id: copy.id };
}

/**
 * Menghapus langkah. Panah yang menuju langkah itu disambungkan ke tujuan tunggalnya
 * (bila ada); selain itu panah dilepas.
 */
export function removeStep(sop: Sop, id: string): Sop {
  const target = sop.steps.find((s) => s.id === id);
  if (!target) return sop;
  const bypass = target.type !== "decision" && target.next.length === 1 && target.next[0].to !== id ? target.next[0].to : "";
  const steps = sop.steps
    .filter((s) => s.id !== id)
    .map((s) => ({
      ...s,
      next: s.next.flatMap((n) => {
        if (n.to !== id) return [n];
        if (bypass) return [{ ...n, to: bypass }];
        return s.type === "decision" ? [{ ...n, to: "" }] : [];
      }),
    }));
  return { ...sop, steps };
}
