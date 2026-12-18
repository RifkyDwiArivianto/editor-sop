import { expect, test } from "@playwright/test";
import { masuk, bukaTab } from "./helpers";

test("buat SOP dari template, ubah satu langkah, muat ulang, buka pratinjau cetak", async ({ page }) => {
  await masuk(page);
  await page.goto("/template/surat-desa");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("surat keterangan domisili");
  await page.getByRole("button", { name: "Pakai template ini" }).click();

  await expect(page).toHaveURL(/\/editor\/sop_/);
  await bukaTab(page, "Prosedur");
  await expect(page.locator('ol[aria-label="Daftar langkah"] > li')).toHaveCount(10);

  const uraian = page.getByLabel(/Uraian langkah \d+/);
  await uraian.nth(1).fill("Mengajukan permohonan di loket");
  await expect(page.getByText("Tersimpan di browser ini")).toBeVisible();

  await page.reload();
  await bukaTab(page, "Prosedur");
  await expect(page.getByLabel(/Uraian langkah \d+/).nth(1)).toHaveValue("Mengajukan permohonan di loket");

  await bukaTab(page, "Pratinjau dan cetak");
  await expect(page.locator(".sop-page").first()).toBeVisible();
  expect(await page.locator("section.sop-page").count()).toBeGreaterThanOrEqual(2);
});

test("pemeriksa kelengkapan: masalah ditampilkan, bisa dibuka, dan cetak butuh konfirmasi", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __printed: number }).__printed = 0;
    window.print = () => { (window as unknown as { __printed: number }).__printed++; };
  });
  await masuk(page);
  await page.goto("/template/pendaftaran-pasien");
  await page.getByRole("button", { name: "Pakai template ini" }).click();
  await bukaTab(page, "Prosedur");
  await expect(page.locator('ol[aria-label="Daftar langkah"] > li')).toHaveCount(10);

  // Rusak: jadikan langkah 2 sebuah keputusan; cabangnya belum punya tujuan
  await page.getByLabel(/Uraian langkah \d+/).nth(1).click(); // membuka pengaturan langkah 2
  await page.getByLabel("Jenis langkah").selectOption("decision");
  await bukaTab(page, "Pratinjau dan cetak");
  const panel = page.getByRole("region", { name: "Pemeriksaan kelengkapan" });
  await expect(panel).toContainText("cabang yang belum diarahkan");
  await expect(panel).toContainText("Nama instansi");

  await page.getByRole("button", { name: "Cetak / simpan PDF" }).click();
  await expect(page.getByRole("button", { name: "Cetak tetap" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(0);
  await page.getByRole("button", { name: "Cetak tetap" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);

  await panel.getByRole("button", { name: "Buka langkah" }).first().click();
  await expect(page.locator("#sidebar").getByRole("button", { name: /^Prosedur/ })).toHaveAttribute("aria-current", "page");
});

test("SOP yang sehat tidak menampilkan masalah struktur", async ({ page }) => {
  await masuk(page);
  await page.goto("/template/peminjaman-alat-lab");
  await page.getByRole("button", { name: "Pakai template ini" }).click();
  await bukaTab(page, "Pratinjau dan cetak");
  const panel = page.getByRole("region", { name: "Pemeriksaan kelengkapan" });
  await expect(panel).toBeVisible();
  await expect(panel).not.toContainText("Kesalahan");
});

test("halaman Dokumen: penanda isian kosong, pengaturan tampilan, dan reset", async ({ page }) => {
  await masuk(page);
  await page.goto("/template/pendaftaran-pasien");
  await page.getByRole("button", { name: "Pakai template ini" }).click();
  await bukaTab(page, "Pratinjau dan cetak");

  // penanda kuning di pratinjau membuka isian yang bersangkutan
  await page.getByRole("button", { name: "Nama instansi / usaha belum diisi" }).click();
  await expect(page.locator("#sidebar").getByRole("button", { name: /^Identitas/ })).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#meta-organization")).toBeFocused();

  // pengaturan tampilan langsung berlaku di pratinjau
  await bukaTab(page, "Pratinjau dan cetak");
  await page.getByRole("tab", { name: "Tampilan" }).click();
  await expect(page.getByText("Disusun oleh")).toBeVisible();
  await page.getByRole("switch", { name: /Blok tanda tangan/ }).uncheck();
  await expect(page.getByText("Disusun oleh")).toHaveCount(0);
  await page.getByRole("button", { name: "Besarkan huruf" }).click();
  await expect(page.getByText("10 pt")).toBeVisible();
  await page.getByRole("radio", { name: /Times/ }).check();
  await expect(page.getByRole("radio", { name: /Times/ })).toBeChecked();

  await page.getByRole("button", { name: "Kembalikan ke standar" }).click();
  await expect(page.getByText("9 pt")).toBeVisible();
  await expect(page.getByText("Disusun oleh")).toBeVisible();
});
