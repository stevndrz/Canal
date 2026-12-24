import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { nuevoAparato } from "./aparatos";

/**
 * Qué hace la app con un canal que no da señal. Tras dos fallos se aparta al
 * final de su sección, para no tropezar siempre con él; aquí se comprueba que
 * eso no estorba a quien lo está viendo y que solo se apunta lo que toca.
 */

/** Todas las emisiones contestan 404: hls.js las da por caídas al momento. */
async function sinEmisiones(contexto: BrowserContext) {
  await contexto.route(/^https:\/\//, (ruta) =>
    ruta.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } }),
  );
}

const sinSenal = (page: Page) => page.getByRole("button", { name: "Reintentar" });

const fallosApuntados = (page: Page) =>
  page.evaluate(() => {
    const guardado = JSON.parse(localStorage.getItem("canalcasa:caidos") ?? "{}") as { mapa?: Record<string, { fallos: number }> };
    return Object.values(guardado.mapa ?? {}).map(({ fallos }) => fallos);
  });

test("El que se está viendo no cambia de sitio aunque falle: el siguiente sigue siendo su vecino", async ({ browser }) => {
  const contexto = await nuevoAparato(browser, "pc");
  await sinEmisiones(contexto);
  const page = await contexto.newPage();
  await page.goto("/");
  const tarjeta = page.locator(".live-card");
  const poner = async (nombre: string) => {
    await page.locator(".casa-boton", { hasText: nombre }).click();
    await expect(tarjeta).toHaveAttribute("aria-label", `En directo: ${nombre}`);
    await expect(sinSenal(page)).toBeVisible();
  };
  // Dos fallos de Canal 3, el primero de la lista: ya está dado por caído.
  await poner("Canal 3");
  await poner("Canal 7");
  await poner("Canal 3");
  await expect.poll(async () => Math.max(0, ...(await fallosApuntados(page)))).toBeGreaterThanOrEqual(2);

  await tarjeta.getByRole("button", { name: "Canal siguiente", exact: true }).click();
  await expect(tarjeta).toHaveAttribute("aria-label", "En directo: Canal 7");
  await contexto.close();
});

test("La tele también aprende qué canales no dan señal", async ({ browser }) => {
  const contexto = await nuevoAparato(browser, "tele");
  await sinEmisiones(contexto);
  const page = await contexto.newPage();
  await page.goto("/");
  await expect(page.locator(".reproductor-completo")).toBeVisible();
  await expect(sinSenal(page)).toBeVisible();
  await expect.poll(() => fallosApuntados(page)).toEqual([1]);
  await contexto.close();
});

test("Con el internet caído no se apunta nada: la culpa no es del canal", async ({ browser }) => {
  const contexto = await nuevoAparato(browser, "pc");
  await sinEmisiones(contexto);
  // Nuestro servidor tampoco contesta, que es como se nota que no hay internet.
  await contexto.route("**/icon.svg*", (ruta) => ruta.abort("internetdisconnected"));
  const page = await contexto.newPage();
  await page.goto("/");
  await expect(sinSenal(page)).toBeVisible();
  await page.waitForTimeout(1000);
  expect(await fallosApuntados(page)).toEqual([]);
  await contexto.close();
});

test("Un enlace a una pantalla que no existe abre Inicio", async ({ browser }) => {
  const contexto = await nuevoAparato(browser, "pc");
  const page = await contexto.newPage();
  await page.goto("/?vista=livetv");
  await expect(page.locator(".live-card")).toBeVisible();
  await contexto.close();
});
