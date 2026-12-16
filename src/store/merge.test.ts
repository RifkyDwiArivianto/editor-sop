import { describe, expect, it } from "vitest";
import { SAMPLE_ACCOUNTS } from "@/domain/accounts";
import { createEmptySop } from "@/domain/sop";
import { ConflictError, mergeWorkspace } from "./merge";
import { addNewDoc, emptyWorkspace, type CommentEntry, type DocRecord, type WorkspaceState } from "./workspace";

const doc = (id: string, title: string) => ({ id, title, number: id }) as DocRecord;
const ws = (...docs: DocRecord[]): WorkspaceState => ({ ...emptyWorkspace(), docs: Object.fromEntries(docs.map((d) => [d.id, d])) });

describe("mergeWorkspace", () => {
  it("mempertahankan dokumen milik pengguna lain", () => {
    const out = mergeWorkspace(ws(doc("a", "1")), ws(doc("a", "2")), ws(doc("a", "1"), doc("b", "x")));
    expect(out.docs.a.title).toBe("2");
    expect(out.docs.b.title).toBe("x");
  });
  it("menolak bila dokumen yang sama diubah dua pihak", () => {
    expect(() => mergeWorkspace(ws(doc("a", "1")), ws(doc("a", "2")), ws(doc("a", "3")))).toThrow(ConflictError);
  });

  it("tidak menggagalkan suntingan pemilik saat orang lain menambahkan komentar", () => {
    const rina = SAMPLE_ACCOUNTS[0];
    const baseWs = addNewDoc(emptyWorkspace(), createEmptySop("a"), rina, null, 2026).workspace;
    const baseDoc = baseWs.docs.a;

    // Pemilik menyunting judul dan isi draf di lokal
    const localDoc: DocRecord = {
      ...baseDoc,
      title: "SOP Baru Disunting",
      updatedAt: "2026-12-14T08:05:00.000Z",
      drafts: baseDoc.drafts.map((d) => ({
        ...d,
        updatedAt: "2026-12-14T08:05:00.000Z",
        sop: { ...d.sop, meta: { ...d.sop.meta, title: "SOP Baru Disunting" } },
      })),
    };

    // Orang lain menambahkan komentar (beserta riwayat & updatedAt) di server
    const comment: CommentEntry = {
      id: "cm-1",
      initials: "HW",
      author: "Hendra Wijaya",
      target: "Langkah 1",
      text: "Mohon perjelas waktunya",
      date: "Hari ini · 08.04",
      replies: [],
    };
    const serverDoc: DocRecord = {
      ...baseDoc,
      updatedAt: "2026-12-14T08:04:00.000Z",
      comments: [comment],
      history: [{ id: "hx-cm", date: "Hari ini", initials: "HW", text: "Hendra Wijaya mengomentari Langkah 1", time: "08.04" }, ...baseDoc.history],
    };

    const merged = mergeWorkspace(baseWs, ws(localDoc), ws(serverDoc));
    expect(merged.docs.a.title).toBe("SOP Baru Disunting");
    expect(merged.docs.a.drafts[0].sop.meta.title).toBe("SOP Baru Disunting");
    expect(merged.docs.a.comments).toEqual([comment]);
    expect(merged.docs.a.history.some((h) => h.id === "hx-cm")).toBe(true);
    expect(merged.docs.a.updatedAt).toBe("2026-12-14T08:05:00.000Z");
  });

  it("menggabungkan komentar dari dua pihak sekaligus tanpa konflik", () => {
    const rina = SAMPLE_ACCOUNTS[0];
    const baseWs = addNewDoc(emptyWorkspace(), createEmptySop("a"), rina, null, 2026).workspace;
    const baseDoc = baseWs.docs.a;
    const c1: CommentEntry = { id: "cm-1", initials: "RM", author: "Rina", target: "Umum", text: "Satu", date: "08.01", replies: [] };
    const c2: CommentEntry = { id: "cm-2", initials: "HW", author: "Hendra", target: "Umum", text: "Dua", date: "08.02", replies: [] };

    const merged = mergeWorkspace(
      baseWs,
      ws({ ...baseDoc, comments: [c1] }),
      ws({ ...baseDoc, comments: [c2] }),
    );
    expect(merged.docs.a.comments.map((c) => c.id)).toEqual(["cm-1", "cm-2"]);
  });
});
