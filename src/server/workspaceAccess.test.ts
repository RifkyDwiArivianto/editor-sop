import { describe, expect, it } from "vitest";
import { SAMPLE_ACCOUNTS } from "@/domain/accounts";
import { createEmptySop } from "@/domain/sop";
import type { PublicAccount } from "./accounts";
import { applyWorkspaceUpdate, filterWorkspaceForAccount } from "./workspaceAccess";
import { addNewDoc, emptyWorkspace, type DocRecord, type VersionEntry, type WorkspaceState } from "@/store/workspace";

const asPublic = (acc: (typeof SAMPLE_ACCOUNTS)[number], isAdmin = false): PublicAccount => ({
  ...acc,
  email: `${acc.id}@contoh.id`,
  isAdmin,
});

const rina = asPublic(SAMPLE_ACCOUNTS[0]); // staf sek
const hendra = asPublic(SAMPLE_ACCOUNTS[1]); // kepala-bagian sek
const dewi = asPublic(SAMPLE_ACCOUNTS[2]); // staf keu
const bambang = asPublic(SAMPLE_ACCOUNTS[4]); // kepala-divisi null
const admin = asPublic(SAMPLE_ACCOUNTS[0], true);

function seedWorkspace(): WorkspaceState {
  let ws = emptyWorkspace();
  const docA = addNewDoc(ws, createEmptySop("doc-sek"), rina, null, 2026);
  ws = docA.workspace;
  const docB = addNewDoc(ws, createEmptySop("doc-keu"), dewi, null, 2026);
  ws = docB.workspace;
  return ws;
}

describe("filterWorkspaceForAccount()", () => {
  it("tidak membocorkan draf departemen lain ke staf dari departemen berbeda", () => {
    const ws = seedWorkspace();
    const forDewi = filterWorkspaceForAccount(ws, dewi);
    expect(Object.keys(forDewi?.docs ?? {})).toEqual(["doc-keu"]);
    expect(forDewi?.audit.every((e) => e.docId === "doc-keu")).toBe(true);
  });

  it("menyembunyikan draf aktif untuk pembaca level published, tetapi tetap menyertakan versi terbit", () => {
    const ws = seedWorkspace();
    const docSek = ws.docs["doc-sek"];
    const publishedDoc: DocRecord = {
      ...docSek,
      versions: [{ id: "v1", version: "1.0", label: "Terbit", note: "", createdAt: "2026-12-14", sop: { ...docSek.drafts[0].sop, status: "published" } } as VersionEntry],
    };
    const nextWs: WorkspaceState = { ...ws, docs: { ...ws.docs, "doc-sek": publishedDoc } };

    const forBambang = filterWorkspaceForAccount(nextWs, bambang);
    expect(Object.keys(forBambang?.docs ?? {})).toEqual(["doc-sek"]);
    expect(forBambang?.docs["doc-sek"].drafts).toEqual([]);
    expect(forBambang?.docs["doc-sek"].versions).toHaveLength(1);
  });
});

describe("applyWorkspaceUpdate()", () => {
  it("menolak staf biasa yang mencoba menghapus SOP lewat PUT /api/workspace", () => {
    const ws = seedWorkspace();
    const res = applyWorkspaceUpdate(ws, { ...ws, docs: {} }, rina);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(403);
  });

  it("mempertahankan SOP departemen lain saat staf menyimpan workspace hasil saringan", () => {
    const ws = seedWorkspace();
    const rinaView = filterWorkspaceForAccount(ws, rina)!;
    const editedRina = {
      ...rinaView,
      docs: {
        ...rinaView.docs,
        "doc-sek": { ...rinaView.docs["doc-sek"], title: "Judul Baru Rina" },
      },
    };
    const res = applyWorkspaceUpdate(ws, editedRina, rina);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.workspace.docs["doc-sek"].title).toBe("Judul Baru Rina");
      expect(res.workspace.docs["doc-keu"]).toBeDefined();
    }
  });

  it("menolak staf yang mencoba mengubah dokumen departemen lain", () => {
    const ws = seedWorkspace();
    const forged = {
      ...ws,
      docs: {
        ...ws.docs,
        "doc-sek": { ...ws.docs["doc-sek"], title: "Diubah Dewi" },
      },
    };
    const res = applyWorkspaceUpdate(ws, forged, dewi);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(403);
  });

  it("mengizinkan pembaca hanya-lihat menambah komentar, tetapi menolak suntingan isi SOP", () => {
    const ws = seedWorkspace();
    const hendraView = filterWorkspaceForAccount(ws, hendra)!;
    const withComment = {
      ...hendraView,
      docs: {
        ...hendraView.docs,
        "doc-sek": {
          ...hendraView.docs["doc-sek"],
          comments: [{ id: "cm1", initials: "HW", author: hendra.name, target: "Umum", text: "Catatan", date: "08.00", replies: [] }],
        },
      },
    };
    expect(applyWorkspaceUpdate(ws, withComment, hendra).ok).toBe(true);

    const withTitleEdit = {
      ...hendraView,
      docs: {
        ...hendraView.docs,
        "doc-sek": { ...hendraView.docs["doc-sek"], title: "Diubah Pengawas" },
      },
    };
    const rejected = applyWorkspaceUpdate(ws, withTitleEdit, hendra);
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) expect(rejected.status).toBe(403);
  });

  it("menolak penghapusan SOP, juga oleh admin", () => {
    const ws = seedWorkspace();
    const res = applyWorkspaceUpdate(ws, { ...ws, docs: { "doc-keu": ws.docs["doc-keu"] } }, admin);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(403);
  });

  it("mengabaikan perubahan config dan folder lama dari admin, tetapi menerima folder baru", () => {
    const ws = seedWorkspace();
    const incoming = {
      ...ws,
      config: { ...ws.config, numberPattern: "X/{n}" },
      folders: [{ ...ws.folders[0], name: "Diganti" }, ...ws.folders.slice(1), { id: "f-baru", name: "Baru", parentId: null }],
    };
    const res = applyWorkspaceUpdate(ws, incoming, admin);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.workspace.config).toEqual(ws.config);
      expect(res.workspace.folders.find((f) => f.id === ws.folders[0].id)?.name).toBe(ws.folders[0].name);
      expect(res.workspace.folders.some((f) => f.id === "f-baru")).toBe(true);
    }
  });
});
