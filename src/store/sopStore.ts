import { create } from "zustand";
import { temporal } from "zundo";
import type { Sop } from "@/domain/sop";

export type SaveStatus = "memuat" | "menyimpan" | "tersimpan" | "gagal";

interface SopState {
  sop: Sop | null;
  status: SaveStatus;
  setSop: (sop: Sop | null) => void;
  apply: (fn: (sop: Sop) => Sop) => void;
  setStatus: (status: SaveStatus) => void;
}

const BURST_MS = 600;
let lastEdit = 0;

export const useSopStore = create<SopState>()(
  temporal(
    (set) => ({
      sop: null,
      status: "memuat",
      setSop: (sop) => {
        lastEdit = 0;
        set({ sop });
      },
      // Ketikan beruntun digabung: hanya keadaan sebelum rentetan edit yang masuk riwayat undo.
      // Hanya edit pengguna (apply) yang dihitung; pemuatan dokumen dan perubahan status tidak.
      apply: (fn) => {
        const now = Date.now();
        const merge = now - lastEdit < BURST_MS;
        lastEdit = now;
        const t = useSopStore.temporal.getState();
        if (merge) t.pause();
        try {
          set((st) => (st.sop ? { sop: fn(st.sop) } : st));
        } finally {
          if (merge) t.resume();
        }
      },
      // status bukan bagian dari riwayat: jangan dihitung sebagai perubahan oleh pelacak undo
      setStatus: (status) => {
        const t = useSopStore.temporal.getState();
        t.pause();
        try {
          set({ status });
        } finally {
          t.resume();
        }
      },
    }),
    {
      limit: 100,
      partialize: (state) => ({ sop: state.sop }),
      equality: (a, b) => a.sop === b.sop,
    },
  ),
);
