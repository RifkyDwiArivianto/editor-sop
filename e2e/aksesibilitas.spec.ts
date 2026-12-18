import AxeBuilder from "@axe-core/playwright";
import { bukaTab, masuk } from "./helpers";
import { expect, test, type Page } from "@playwright/test";

const VIEWPORTS = [
  { name: "HP 375px", viewport: { width: 375, height: 812 }, mobile: true },
  { name: "desktop 1280px", viewport: { width: 1280, height: 800 }, mobile: false },
];

async function startFromTemplate(page: Page, slug = "surat-desa") {
  await masuk(page);
  await page.goto(`/template/${slug}`);
  await page.getByRole("button", { name: "Pakai template ini" }).click();
  await expect(page).toHaveURL(/\/editor\/sop_/);
  await expect(page.locator("#sidebar")).toBeVisible();
}

async function noHorizontalOverflow(page: Page) {
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(o.sw, `halaman melebar ke samping di ${page.url()}`).toBeLessThanOrEqual(o.cw);
}

for (const v of VIEWPORTS) {
  test.describe(v.name, () => {
    test.use({ viewport: v.viewport, hasTouch: v.mobile, isMobile: v.mobile });

    test("semua layar bebas pelanggaran axe (WCAG 2.1 AA) dan tidak melebar ke samping", async ({ page }) => {
      for (const path of ["/", "/template/surat-desa"]) {
        await page.goto(path);
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "best-practice"]).analyze();
        expect(r.violations.map((x) => x.id), path).toEqual([]);
        await noHorizontalOverflow(page);
      }
      await startFromTemplate(page);
      for (const tab of ["Prosedur", "Identitas", "Dasar SOP", "Pengesahan dan revisi", "Pratinjau dan cetak"]) {
        await bukaTab(page, tab);
        if (tab === "Pratinjau dan cetak") await expect(page.locator("section.sop-page").first()).toBeVisible();
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "best-practice"]).analyze();
        expect(r.violations.map((x) => x.id), tab).toEqual([]);
        await noHorizontalOverflow(page);
        if (tab === "Pratinjau dan cetak") {
          // panel kanan, tab Tampilan
          await page.getByRole("tab", { name: "Tampilan" }).click();
          const r2 = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "best-practice"]).analyze();
          expect(r2.violations.map((x) => x.id), "Dokumen / Tampilan").toEqual([]);
          await noHorizontalOverflow(page);
        }
      }
    });
  });
}

test.describe("HP 375px", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test("tombol berkas dilipat ke menu, dan tabel/flowchart bergantian", async ({ page }) => {
    await startFromTemplate(page);
    await bukaTab(page, "Prosedur");
    await expect(page.getByRole("searchbox", { name: /Cari di/ })).toBeHidden();
    await page.getByText("Semua SOP", { exact: true }).click();
    await expect(page.getByRole("searchbox", { name: /Cari di/ })).toBeVisible();
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Flowchart", exact: true }).click();
    await expect(page.getByRole("region", { name: /Kanvas flowchart/ })).toBeVisible();
    await expect(page.locator('ol[aria-label="Daftar langkah"]')).toBeHidden();
    await noHorizontalOverflow(page);
    await page.getByRole("button", { name: "Isi langkah", exact: true }).click();
    await expect(page.locator('ol[aria-label="Daftar langkah"]')).toBeVisible();
  });
});

test.describe("keyboard dan panduan", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  test("tautan lewati, panah pada tab, dan panduan tampil sekali", async ({ page }) => {
    await startFromTemplate(page);

    // panduan pembukaan pertama
    await expect(page.getByRole("region", { name: "Panduan singkat" })).toBeVisible();
    await page.getByRole("button", { name: "Mengerti" }).click();
    await expect(page.getByRole("region", { name: "Panduan singkat" })).toBeHidden();
    await page.reload();
    await expect(page.getByRole("tab", { name: "Prosedur" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Panduan singkat" })).toBeHidden();

    // tautan lewati adalah fokus pertama (muat ulang agar urutan Tab mulai dari awal dokumen)
    await page.reload();
    await expect(page.getByRole("tab", { name: "Prosedur" })).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Lewati ke konten" })).toBeFocused();

    // panah, Home, End pada tab
    const prosedur = page.getByRole("tab", { name: "Prosedur" });
    await prosedur.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Pengesahan dan revisi" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tab", { name: "Pengesahan dan revisi" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.getByRole("tab", { name: "Pratinjau dan cetak" })).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Home");
    await expect(page.getByRole("tab", { name: "Identitas" })).toHaveAttribute("aria-selected", "true");
  });

  test("undo dengan pintasan keyboard saat fokus di luar kolom isian", async ({ page }) => {
    await startFromTemplate(page);
    await page.getByRole("button", { name: "Mengerti" }).click();
    await bukaTab(page, "Prosedur");
    await page.getByLabel(/Uraian langkah \d+/).first().click(); // membuka pengaturan langkah 1
    await page.getByRole("button", { name: "Hapus langkah", exact: true }).first().click();
    await expect(page.locator('ol[aria-label="Daftar langkah"] > li')).toHaveCount(9);
    await page.locator("main").press("Control+z");
    await expect(page.locator('ol[aria-label="Daftar langkah"] > li')).toHaveCount(10);
    await page.locator("main").press("Control+Shift+z");
    await expect(page.locator('ol[aria-label="Daftar langkah"] > li')).toHaveCount(9);
  });
});

test.describe("sidebar", () => {
  test("bisa diciutkan, pilihan diingat, dan semua bagian tetap bisa dibuka", async ({ page }) => {
    await startFromTemplate(page);
    await page.getByRole("button", { name: "Mengerti" }).click();
    const side = page.locator("#sidebar");
    await expect(side).toHaveAttribute("data-collapsed", "false");

    await page.getByRole("button", { name: "Ciutkan sidebar" }).click();
    await expect(side).toHaveAttribute("data-collapsed", "true");
    await expect(page.getByRole("tabpanel")).toBeVisible();

    await page.reload();
    await expect(page.locator("#sidebar")).toHaveAttribute("data-collapsed", "true");
    await page.getByRole("button", { name: "Bentangkan sidebar" }).click();
    await expect(page.locator("#sidebar")).toHaveAttribute("data-collapsed", "false");
  });

  test("menu halaman kerja menandai halaman aktif", async ({ page }) => {
    await startFromTemplate(page);
    const nav = page.locator("#sidebar");
    await bukaTab(page, "Prosedur");
    await expect(nav.getByRole("button", { name: /^Prosedur/ })).toHaveAttribute("aria-current", "page");
    await bukaTab(page, "Pengesahan dan revisi");
    await expect(nav.getByRole("button", { name: /^Pengesahan dan revisi/ })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("button", { name: /^Prosedur/ })).not.toHaveAttribute("aria-current", "page");
  });
});

test.describe("sidebar di HP", () => {
  test.use({ viewport: { width: 375, height: 740 } });
  test("menjadi bilah bawah dan tidak menutupi isi atau melebar", async ({ page }) => {
    await startFromTemplate(page);
    const box = await page.locator("#sidebar").boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeGreaterThan(700); // menempel di bawah layar
    await expect(page.getByRole("button", { name: "Ciutkan sidebar" })).toBeHidden();
    await noHorizontalOverflow(page);
  });
});
