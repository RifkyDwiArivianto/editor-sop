import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("belum masuk diarahkan ke layar masuk; masuk, ganti akun, dan batas akses dokumen", async ({ page }) => {
  // belum masuk → layar masuk dengan lima akun contoh
  await page.goto("/");
  await expect(page).toHaveURL(/\/masuk/);
  await expect(page.getByRole("heading", { level: 1, name: "Masuk" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Masuk sebagai/ })).toHaveCount(5);
  const axeRes = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "best-practice"]).analyze();
  expect(axeRes.violations.map((x) => x.id)).toEqual([]);

  // masuk sebagai Marlina → editor terbuka dengan identitas dari akun
  await page.getByRole("button", { name: /Masuk sebagai Marlina Siahaan/ }).click();
  await expect(page).toHaveURL(/\/editor\//);
  await page.getByRole("button", { name: "Mengerti" }).click();
  const sidebar = page.locator("#sidebar");
  await expect(sidebar.getByText("Marlina Siahaan")).toBeVisible();
  const urlMarlina = page.url();

  // ganti akun ke Wayan lewat Pengaturan > Akun
  await sidebar.getByRole("button", { name: "Buka pengaturan" }).click();
  let setDlg = page.getByRole("dialog", { name: "Pengaturan" });
  await setDlg.getByRole("button", { name: "Akun" }).click();
  await setDlg.getByRole("button", { name: /Wayan Sudiarta/ }).click();
  await expect(sidebar.getByText("Wayan Sudiarta")).toBeVisible();
  expect(page.url()).not.toBe(urlMarlina);

  // SOP milik Marlina belum dibagikan → Wayan tidak punya akses
  await page.goto(urlMarlina);
  await expect(page.getByRole("heading", { name: "SOP ini tidak bisa dibuka" })).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("tidak punya akses");

  // kembali sebagai Marlina lewat layar masuk, lalu bagikan ke Wayan
  await page.getByRole("link", { name: "Ganti akun" }).click();
  await page.getByRole("button", { name: /Masuk sebagai Marlina Siahaan/ }).click();
  await expect(page).toHaveURL(urlMarlina);
  await page.getByRole("button", { name: "Tim & Akses" }).click();
  const shareDlg = page.getByRole("dialog", { name: /Bagikan/ });
  await shareDlg.getByLabel("Pilih akun").selectOption({ label: "Wayan Sudiarta · Staf Kesekretariatan" });
  await shareDlg.getByLabel("Hak akses").selectOption("Dapat melihat");
  await shareDlg.getByRole("button", { name: "Tambah" }).click();
  await expect(shareDlg.getByText("Wayan Sudiarta")).toBeVisible();
  await shareDlg.getByRole("button", { name: "Selesai" }).click();

  // sekarang Wayan bisa membuka SOP itu; tetapi bukan pemilik, jadi tidak bisa mengatur akses
  await sidebar.getByRole("button", { name: "Buka pengaturan" }).click();
  setDlg = page.getByRole("dialog", { name: "Pengaturan" });
  await setDlg.getByRole("button", { name: "Akun" }).click();
  await setDlg.getByRole("button", { name: /Wayan Sudiarta/ }).click();
  await expect(sidebar.getByText("Wayan Sudiarta")).toBeVisible();
  await page.goto(urlMarlina);
  await expect(page.getByRole("tab", { name: "Prosedur" })).toBeVisible();
  await page.getByRole("button", { name: "Tim & Akses" }).click();
  await expect(page.getByText("Hanya pemilik SOP yang bisa mengatur siapa yang punya akses.")).toBeVisible();
});
