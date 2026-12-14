import { expect, test } from "@playwright/test";

for (const agente of ["Smart-TV Tizen 5.0", "Android TV CanalCasa/1.0"]) {
  test(agente + " abre el directo y permite volver a Inicio", async ({ browser }) => {
    const contexto = await browser.newContext({ userAgent: agente });
    try {
      const page = await contexto.newPage();
      await page.goto("/", { waitUntil: "commit" });
      await expect(page.locator(".reproductor-completo video")).toBeAttached();
      await page.keyboard.press("Escape");
      await expect(page.locator(".live-card")).toBeVisible();
    } finally {
      await contexto.close();
    }
  });
}
