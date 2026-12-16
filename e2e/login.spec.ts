import { expect, test } from "@playwright/test";
import { masuk } from "./helpers";

test("tanpa sesi, membuka editor diarahkan ke layar masuk", async ({ page }) => {
  await page.goto("/editor/sop_tanpa_sesi");
  await expect(page).toHaveURL(/\/masuk$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Masuk");
});

test("setelah masuk, SOP baru langsung bernomor otomatis, terkunci, dan unitnya terisi dari akun", async ({ page }) => {
  await masuk(page, "Dewi Lestari");
  await page.getByRole("button", { name: "Mengerti" }).click({ timeout: 3000 }).catch(() => undefined);
  await page.getByRole("tab", { name: "Identitas" }).click();
  const nomor = page.getByLabel("Nomor SOP");
  await expect(nomor).toHaveValue(/^SOP\/KEU\/001\/\d{4}$/);
  await expect(nomor).toHaveAttribute("readonly", "");
  await expect(page.getByLabel("Unit kerja")).toHaveValue("Keuangan");

  await page.reload();
  await page.getByRole("tab", { name: "Identitas" }).click();
  await expect(page.getByLabel("Nomor SOP")).toHaveValue(/^SOP\/KEU\/001\/\d{4}$/);
});

test("SOP milik satu akun tidak bisa dibuka akun lain yang belum diberi akses", async ({ page }) => {
  await masuk(page, "Rina Maharani");
  const milikRina = page.url();

  await page.goto("/masuk");
  await page.getByRole("button", { name: /Dewi Lestari/ }).click();
  await expect(page).toHaveURL(/\/editor\//);

  await page.goto(milikRina);
  await expect(page.getByText("tidak dibagikan kepada akun Anda")).toBeVisible();
});
