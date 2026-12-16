import { describe, expect, it } from "vitest";
import { metaAsText, metaHasText, metaPatchFromText } from "./metaText";
import { emptyMeta } from "./sop";

describe("adapter teks bidang daftar", () => {
  it("daftar tampil satu butir per baris dan bisa ditulis balik persis sama, termasuk baris kosong di ujung", () => {
    const m = { ...emptyMeta(), legalBasis: ["UU 1", "UU 2"] };
    expect(metaAsText(m, "legalBasis")).toBe("UU 1\nUU 2");
    const patched = { ...m, ...metaPatchFromText(m, "legalBasis", "UU 1\nUU 2\n") };
    expect(patched.legalBasis).toEqual(["UU 1", "UU 2", ""]);
    expect(metaAsText(patched, "legalBasis")).toBe("UU 1\nUU 2\n");
  });

  it("bidang berentri mempertahankan kolom lain menurut urutan baris", () => {
    const m = {
      ...emptyMeta(),
      recording: [{ name: "Register", owner: "Admin", location: "Lemari A", retention: "5 tahun" }],
    };
    const patched = { ...m, ...metaPatchFromText(m, "recording", "Register induk\nFormulir B") };
    expect(patched.recording).toEqual([
      { name: "Register induk", owner: "Admin", location: "Lemari A", retention: "5 tahun" },
      { name: "Formulir B", owner: "", location: "", retention: "" },
    ]);
  });

  it("bidang teks biasa lewat apa adanya", () => {
    const m = emptyMeta();
    expect({ ...m, ...metaPatchFromText(m, "title", "Judul") }.title).toBe("Judul");
    expect(metaAsText({ ...m, title: "Judul" }, "title")).toBe("Judul");
  });

  it("metaHasText mengabaikan baris kosong", () => {
    const m = { ...emptyMeta(), equipment: "\n  " };
    expect(metaHasText(m, "equipment")).toBe(false);
    expect(metaHasText({ ...m, equipment: "\nPrinter" }, "equipment")).toBe(true);
  });
});
