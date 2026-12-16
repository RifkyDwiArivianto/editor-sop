import { expect, type Page } from "@playwright/test";

/** Masuk lewat layar login simulasi. Setiap tes memakai konteks browser baru, jadi harus masuk lagi. */
export async function masuk(page: Page, nama = "Rina Maharani") {
  await page.goto("/masuk");
  await page.getByRole("button", { name: new RegExp(nama) }).click();
  await expect(page).toHaveURL(/\/editor\//);
}

/**
 * Membuka halaman kerja editor. Di HP ia berupa tab di bilah bawah; di desktop berupa tombol navigasi
 * di sidebar (aria-current), jadi cari tab dulu lalu jatuh ke tombol sidebar.
 */
export async function bukaTab(page: Page, nama: string) {
  const escaped = nama.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tab = page.getByRole("tab", { name: new RegExp(`^${escaped}(?:\\s|,|$)`) });
  if (await tab.isVisible()) {
    await tab.click();
    return;
  }
  await page.locator("#sidebar").getByRole("button", { name: new RegExp(`^${nama}`) }).click();
}
