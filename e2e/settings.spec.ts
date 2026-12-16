import { expect, test } from "@playwright/test";
import { masuk } from "./helpers";

test("pengaturan menjelaskan tiap bagian dan bisa dinavigasi dengan papan ketik", async ({ page }) => {
  await masuk(page);
  const guideButton = page.getByRole("button", { name: "Mengerti" });
  if (await guideButton.isVisible()) await guideButton.click();
  await page.locator("#sidebar").getByRole("button", { name: "Buka pengaturan" }).click();

  const dialog = page.getByRole("dialog", { name: "Pengaturan" });
  const tabs = dialog.getByRole("tablist", { name: "Bagian pengaturan" });
  const dialogBox = await dialog.boundingBox();
  const panelBox = await dialog.getByRole("tabpanel").boundingBox();
  expect(dialogBox).not.toBeNull();
  expect(panelBox?.y).toBe(dialogBox?.y);
  await expect(tabs.getByRole("tab", { name: "Tampilan" })).toHaveAttribute("aria-selected", "true");
  await expect(dialog).toContainText("bukan tampilan dokumen yang dicetak");

  await tabs.getByRole("tab", { name: "Akun" }).click();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.getByRole("tab", { name: "Data" })).toHaveAttribute("aria-selected", "true");
  await expect(dialog).toContainText("Ekspor mengunduh SOP yang sedang dibuka");
  await expect(dialog).toContainText("Impor mempertahankan nomor dokumen");

  await tabs.getByRole("tab", { name: "Pintasan" }).click();
  await expect(dialog).toContainText("Gunakan pintasan ini saat fokus tidak sedang berada di kolom isian");
});
