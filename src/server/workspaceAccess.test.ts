import { describe, expect, it } from "vitest";
import { SAMPLE_ACCOUNTS } from "@/domain/accounts";
import { createEmptySop } from "@/domain/sop";
import type { PublicAccount } from "./accounts";
import { applyWorkspaceUpdate, filterWorkspaceForAccount } from "./workspaceAccess";
import { makeAudit } from "@/domain/audit";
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

describe("integritas riwayat, nomor, dan audit", () => {
  const entry = (id: string) => ({ id, date: "Hari ini", initials: "XX", text: id, time: "08.00" });
  /** keadaan server dengan riwayat awal, dan tampilan Rina (pemilik) yang disunting klien */
  const setup = (history: DocRecord["history"]) => {
    const server: WorkspaceState = { ...seedWorkspace() };
    server.docs = { ...server.docs, "doc-sek": { ...server.docs["doc-sek"], history } };
    const view = filterWorkspaceForAccount(server, rina)!;
    const edit = (patch: Partial<DocRecord>, audit = view.audit): WorkspaceState => ({
      ...view,
      audit,
      docs: { ...view.docs, "doc-sek": { ...view.docs["doc-sek"], ...patch } },
    });
    return { server, view, edit };
  };

  it("riwayat boleh bertambah di depan, tetapi tidak boleh dihapus atau diubah, juga oleh pemilik", () => {
    const { server, edit } = setup([entry("a")]);
    expect(applyWorkspaceUpdate(server, edit({ history: [entry("b"), entry("a")] }), rina).ok).toBe(true);
    for (const history of [[], [{ ...entry("a"), text: "dipalsukan" }]]) {
      const res = applyWorkspaceUpdate(server, edit({ history }), rina);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error).toContain("Riwayat");
    }
  });

  it("nomor yang sudah diberikan tidak bisa diubah, juga oleh pemilik", () => {
    const { server, edit } = setup([]);
    expect(server.docs["doc-sek"].number).not.toBe("");
    const res = applyWorkspaceUpdate(server, edit({ number: "SOP/PALSU/001/2026" }), rina);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(403);
      expect(res.error).toContain("Nomor SOP");
    }
  });

  it("entri audit number-assigned dari klien dibuang bila nomornya tidak benar-benar baru diberikan", () => {
    const { server, view, edit } = setup([]);
    const fake = makeAudit("number-assigned", { id: "", name: "Sistem" }, { docId: "doc-sek", number: server.docs["doc-sek"].number }, "palsu");
    const res = applyWorkspaceUpdate(server, edit({}, [...view.audit, fake]), rina);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.workspace.audit.some((e) => e.id === fake.id)).toBe(false);
  });
});

describe("penomoran oleh server", () => {
  /** SOP baru yang disusun klien Rina tanpa tahu isi server: nomor pertama unitnya */
  const lone = (year = 2026) => addNewDoc(emptyWorkspace(), createEmptySop("doc-baru"), rina, null, year);
  const submit = (server: WorkspaceState, added: ReturnType<typeof lone>) => {
    const view = filterWorkspaceForAccount(server, rina)!;
    return applyWorkspaceUpdate(server, { ...view, docs: { ...view.docs, "doc-baru": added.doc }, audit: [...view.audit, ...added.workspace.audit] }, rina);
  };

  it("nomor bentrok (dua penyusun membuat SOP bersamaan) diberi nomor baru oleh server di dokumen, draf, dan audit", () => {
    const server = seedWorkspace();
    const added = lone();
    expect(added.doc.number).toBe(server.docs["doc-sek"].number); // prasyarat: klien memang mengusulkan nomor yang sudah dipakai
    const res = submit(server, added);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const doc = res.workspace.docs["doc-baru"];
    expect(res.adjusted).toBe(true);
    expect(doc.number).not.toBe("");
    expect(doc.number).not.toBe(server.docs["doc-sek"].number);
    expect(doc.drafts.every((d) => d.sop.meta.number === doc.number)).toBe(true);
    const entries = res.workspace.audit.filter((e) => e.docId === "doc-baru");
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.every((e) => e.number === doc.number)).toBe(true);
    const all = Object.values(res.workspace.docs).map((d) => d.number);
    expect(new Set(all).size).toBe(all.length);
  });

  it("nomor yang tidak bentrok dipertahankan dan klien tidak perlu menarik ulang", () => {
    const server = seedWorkspace();
    const added = lone(2027);
    const res = submit(server, added);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.workspace.docs["doc-baru"].number).toBe(added.doc.number);
      expect(res.adjusted).toBeUndefined();
    }
  });

  it("bentrok dengan SOP departemen lain yang tidak terlihat klien juga ditangkap", () => {
    const server = seedWorkspace();
    const hidden = server.docs["doc-keu"].number;
    const added = lone();
    const forged = {
      ...added,
      doc: { ...added.doc, number: hidden, drafts: added.doc.drafts.map((d) => ({ ...d, sop: { ...d.sop, meta: { ...d.sop.meta, number: hidden } } })) },
    };
    const res = submit(server, forged);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.adjusted).toBe(true);
      expect(res.workspace.docs["doc-baru"].number).not.toBe(hidden);
    }
  });

  it("nomor kosong dari klien diisi server", () => {
    const server = seedWorkspace();
    const added = lone(2027);
    const blank = { ...added, doc: { ...added.doc, number: "", drafts: added.doc.drafts.map((d) => ({ ...d, sop: { ...d.sop, meta: { ...d.sop.meta, number: "" } } })) } };
    const res = submit(server, blank);
    expect(res.ok).toBe(true);
    if (res.ok) {
      const all = Object.values(res.workspace.docs).map((d) => d.number);
      expect(res.workspace.docs["doc-baru"].number).not.toBe("");
      expect(new Set(all).size).toBe(all.length);
    }
  });
});
