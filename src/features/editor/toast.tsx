"use client";

import { useSyncExternalStore } from "react";
import { IconClose } from "./icons";

export type ToastData = { id: number; text: string; actionLabel?: string; onAction?: () => void };

let current: ToastData | null = null;
let seq = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Pemberitahuan singkat di bawah layar. Aksi opsional (mis. "Urungkan") hilang bersama toast-nya. */
export function showToast(t: Omit<ToastData, "id">, ms = 8000) {
  clearTimeout(timer);
  current = { ...t, id: ++seq };
  emit();
  timer = setTimeout(dismissToast, ms);
}

export function dismissToast() {
  clearTimeout(timer);
  current = null;
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function ToastHost() {
  const t = useSyncExternalStore(subscribe, () => current, () => null);
  return (
    <div className="no-print pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4" role="status" aria-live="polite">
      {t && (
        <div key={t.id} className="pointer-events-auto flex max-w-[min(520px,100%)] items-center gap-3 rounded-lg bg-ink px-4 py-2.5 text-sm text-white shadow-lg">
          <span className="min-w-0">{t.text}</span>
          {t.actionLabel && t.onAction && (
            <button
              className="shrink-0 rounded px-1 font-semibold text-action-bright underline underline-offset-4 hover:text-white"
              onClick={() => {
                const run = t.onAction;
                dismissToast();
                run?.();
              }}
            >
              {t.actionLabel}
            </button>
          )}
          <button className="shrink-0 rounded px-1 text-white/80 hover:text-white" aria-label="Tutup pemberitahuan" onClick={dismissToast}><IconClose /></button>
        </div>
      )}
    </div>
  );
}
