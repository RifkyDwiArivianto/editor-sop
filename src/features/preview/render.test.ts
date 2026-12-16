import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TEMPLATES } from "@/templates";
import { docInfo } from "@/domain/docView";
import { updateView } from "@/domain/ops";
import { validate } from "@/domain/validate";
import type { Sop, SopView } from "@/domain/sop";
import DocumentPreview from "./DocumentPreview";
import DocumentRail, { type RailTab } from "./DocumentRail";

const noop = () => undefined;
const variants: SopView[] = [
  {},
  { orientation: "portrait" },
  { font: "times", fontPt: 12, density: "loose" },
  { font: "arial", fontPt: 8, density: "tight", show: { quality: false, note: false } },
  { show: { kop: false, identity: false, header: false, signature: false } },
  { show: { hideEmptyRows: true } },
];

const preview = (sop: Sop) => renderToString(h(DocumentPreview, { sop, onFix: noop }));

describe("render pratinjau dokumen", () => {
  for (const t of TEMPLATES) {
    it(`${t.slug}: semua kombinasi pengaturan ter-render tanpa galat`, () => {
      for (const v of variants) expect(preview(updateView(t.sop, v))).toContain("sop-page");
    });
  }

  it("penanda isian kosong ada di layar dan memakai kelas no-print", () => {
    const html = preview(TEMPLATES[0].sop);
    expect(html).toContain("sop-miss no-print");
    expect(html).toContain("Nama instansi / usaha belum diisi");
  });

  it("lembar pengesahan: gambar tanda tangan menggantikan stempel teks; tanpa gambar stempel teks tetap ada", () => {
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const base = TEMPLATES[0].sop;
    const person = { accountId: "u1", name: "Bambang Prasetyo", title: "Direktur" };
    const stamped = (signature?: string): Sop => ({
      ...base,
      status: "published",
      approval: { ...base.approval, approver: person, approvedStamp: { ...person, at: "2026-12-01T03:00:00.000Z", recordId: "appr_1", signature } },
    });
    const withImage = preview(stamped(png));
    expect(withImage).toContain(`alt="Tanda tangan Bambang Prasetyo"`);
    expect(withImage).not.toContain("Terverifikasi Elektronik");
    expect(preview(stamped())).toContain("Terverifikasi Elektronik");
  });

  it("kepala halaman ada secara bawaan", () => {
    expect(preview(TEMPLATES[0].sop)).toMatch(/Halaman 1 dari \d+/);
  });

  it("ruang tanda tangan bisa dimatikan, tetapi kepala halaman wajib tetap tampil", () => {
    const html = preview(updateView(TEMPLATES[0].sop, { show: { signature: false, header: false } }));
    expect(html).not.toContain("Disusun oleh");
    expect(html).toMatch(/Halaman 1 dari \d+/); // kepala dan kaki halaman tidak bisa dimatikan (SPEK §14)
  });
});

describe("render panel kanan", () => {
  const sop = TEMPLATES[0].sop;
  const rail = (tab: RailTab) =>
    renderToString(h(DocumentRail, { info: docInfo(sop), actorCount: sop.actors.length, issues: validate(sop), tab, onTab: noop, onGo: noop, confirming: false, onPrintAnyway: noop, onDismiss: noop, onView: noop, onReset: noop }));

  it("tab Kelengkapan memuat daftar temuan", () => {
    const html = rail("kelengkapan");
    expect(html).toContain("Pemeriksaan kelengkapan");
    expect(html).toContain("Nama instansi / usaha");
  });
  it("tab Tampilan memuat semua kelompok pengaturan", () => {
    const html = rail("tampilan");
    for (const t of ["Orientasi kertas", "Jenis huruf", "Ukuran huruf isi tabel", "Kerapatan baris", "Elemen dokumen", "Kembalikan ke standar"]) expect(html).toContain(t);
  });
});
