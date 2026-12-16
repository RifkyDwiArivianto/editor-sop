import { expect, test } from "@playwright/test";
import { masuk, bukaTab } from "./helpers";

/** NFR: SOP hingga ±50 langkah tetap lancar. Batas sengaja longgar agar tidak rapuh di mesin lambat. */
test("50 langkah: mengetik dan menambah langkah tetap responsif", async ({ page }) => {
  const N = 50;
  const actors = [1, 2, 3, 4].map((i) => ({ id: `a${i}`, name: `Pelaksana ${i}` }));
  const steps = Array.from({ length: N }, (_, k) => {
    const i = k + 1;
    const type = i === 1 ? "start" : i === N ? "end" : i % 7 === 0 ? "decision" : "process";
    const next = type === "end" ? [] : type === "decision" ? [{ to: `s${i + 1}`, label: "Ya" }, { to: `s${Math.max(1, i - 3)}`, label: "Tidak" }] : [{ to: `s${i + 1}` }];
    return { id: `s${i}`, type, text: `Langkah ke-${i} dengan uraian kegiatan yang cukup panjang`, actorId: actors[i % 4].id, next, duration: "5 menit" };
  });
  const sop = { schemaVersion: 1, id: "uji50", meta: {}, actors, steps };

  await masuk(page);
  await expect(page.locator("#sidebar")).toBeVisible(); // editor langsung terbuka dari beranda
  await bukaTab(page, "Prosedur");
  await page.setInputFiles("input[type=file]", { name: "s.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(sop)) });
  await expect(page.getByText("Berkas dimuat: 50 langkah")).toBeVisible();

  const ms = await page.evaluate(async () => {
    const ta = document.querySelectorAll("textarea")[25] as HTMLTextAreaElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
    const times: number[] = [];
    let v = ta.value;
    for (let i = 0; i < 40; i++) {
      v += "x";
      const t = performance.now();
      setter.call(ta, v);
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      times.push(performance.now() - t);
    }
    return times.sort((a, b) => a - b)[20];
  });
  expect(ms, `median per ketikan ${Math.round(ms)} ms`).toBeLessThan(100);

  await bukaTab(page, "Pratinjau dan cetak");
  expect(await page.locator("section.sop-page").count()).toBeGreaterThanOrEqual(4);
});
