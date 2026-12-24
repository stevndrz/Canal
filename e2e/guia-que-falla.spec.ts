import { expect, test } from "@playwright/test";
import { nuevoAparato, pulsarCuandoResponda } from "./aparatos";

/**
 * La programación llega aparte de la lista, por `/api/guia`. Un solo fallo dejaba esos
 * canales en «Sin programación» mientras la guía siguiera abierta.
 */
test("Un fallo de la guía se cura solo al minuto, sin cerrarla y sin insistir antes", async ({ browser }) => {
  const contexto = await nuevoAparato(browser, "pc");
  let falla = true;
  let peticiones = 0;
  await contexto.route("**/api/guia?**", (ruta) => {
    peticiones += 1;
    if (falla) return ruta.fulfill({ status: 429, json: { error: "demasiadas-peticiones" } });
    const params = new URL(ruta.request().url()).searchParams;
    const desde = Number(params.get("desde"));
    const hasta = desde + Number(params.get("horas")) * 3_600_000;
    const canales = params.get("canales")!.split("\n");
    return ruta.fulfill({ json: { programas: canales.map((canal) => [[desde, hasta, `Programa de ${canal}`]]) } });
  });
  const page = await contexto.newPage();
  // A y cinco: lo que se adelanta abajo no cambia de media hora, que pediría otra franja.
  await page.clock.install({ time: new Date("2026-12-24T18:05:00Z") });
  await page.goto("/");
  await pulsarCuandoResponda(page.locator(".casa-boton", { hasText: "Canal 7" }));
  await page.locator(".live-card").getByRole("button", { name: "Pantalla completa", exact: true }).click();
  await expect(page.locator(".reproductor-completo")).toBeVisible();
  await page.keyboard.press("Enter");
  const guia = page.locator(".guia-tv");
  await expect(guia.getByText("Sin programación").first()).toBeVisible();
  await expect.poll(() => peticiones).toBe(1);

  falla = false;
  // Con las flechas para que no se cierre por falta de uso, como quien la está mirando.
  for (let segundos = 0; segundos < 63; segundos += 7) {
    if (segundos < 56) expect(peticiones).toBe(1);
    await page.keyboard.press(segundos % 2 ? "ArrowUp" : "ArrowDown");
    await page.clock.fastForward(7_000);
  }
  for (const canal of ["Canal 3", "Canal 7", "Guatevision"]) {
    await expect(guia.getByText(`Programa de ${canal}`).first()).toBeVisible();
  }
  // Los tres canales, en una sola petición.
  expect(peticiones).toBe(2);
  await contexto.close();
});
