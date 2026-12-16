import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { updateStep } from "@/domain/ops";
import { createEmptySop } from "@/domain/sop";
import { useSopStore } from "./sopStore";

const past = () => useSopStore.temporal.getState().pastStates.length;

describe("riwayat undo", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T10:00:00Z"));
    const st = useSopStore.getState();
    st.setSop(createEmptySop("t", "2026-12-06"));
    useSopStore.temporal.getState().clear();
  });
  afterEach(() => vi.useRealTimers());

  const edit = (text: string) => useSopStore.getState().apply((s) => updateStep(s, s.steps[1].id, { text }));

  it("ketikan beruntun digabung menjadi satu langkah undo", () => {
    edit("a");
    vi.advanceTimersByTime(100);
    edit("ab");
    vi.advanceTimersByTime(100);
    edit("abc");
    expect(past()).toBe(1);
    useSopStore.temporal.getState().undo();
    expect(useSopStore.getState().sop?.steps[1].text).toBe("Kegiatan pertama");
  });

  it("edit yang berjeda lebih dari 600 ms menjadi langkah undo terpisah", () => {
    edit("a");
    vi.advanceTimersByTime(1000);
    edit("b");
    expect(past()).toBe(2);
  });

  it("regresi: perubahan status tidak menelan riwayat undo edit berikutnya", () => {
    useSopStore.getState().setStatus("menyimpan");
    useSopStore.getState().setStatus("tersimpan");
    edit("setelah status");
    expect(past()).toBe(1);
  });

  it("perubahan status tidak masuk riwayat", () => {
    useSopStore.getState().setStatus("menyimpan");
    expect(past()).toBe(0);
    expect(useSopStore.getState().status).toBe("menyimpan");
  });
});
