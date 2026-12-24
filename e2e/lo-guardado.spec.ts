import { expect, test, type Page } from "@playwright/test";
import { nuevoAparato, pulsarCuandoResponda } from "./aparatos";

/**
 * Lo que cada aparato guarda de la familia (favoritos, vistos hace poco…) no se
 * puede perder ni por tener dos pestañas abiertas ni por cambiar de versión.
 */

const guardado = (page: Page, clave: string) =>
  page.evaluate((c) => JSON.parse(localStorage.getItem(c) ?? "null") as unknown, clave);

const estrella = (page: Page, canal: string) =>
  page.locator(".livetv-row", { hasText: canal }).locator(".livetv-row-star").first();

async function marcar(page: Page, canal: string) {
  await pulsarCuandoResponda(estrella(page, canal));
  await expect(estrella(page, canal)).toHaveAttribute("aria-pressed", "true");
}

test("Con dos pestañas abiertas, marcar un favorito en una no borra el de la otra", async ({ browser }) => {
  const contexto = await nuevoAparato(browser, "pc");
  const una = await contexto.newPage();
  const otra = await contexto.newPage();
  for (const page of [una, otra]) {
    await page.goto("/?vista=canales");
    await expect(estrella(page, "Canal 3")).toBeVisible();
  }

  await marcar(una, "Canal 3");
  // La otra se entera sola…
  await expect(estrella(otra, "Canal 3")).toHaveAttribute("aria-pressed", "true");
  // …y al marcar el suyo quedan los dos.
  await marcar(otra, "Canal 7");
  await expect(estrella(una, "Canal 7")).toHaveAttribute("aria-pressed", "true");
  expect(await guardado(una, "canalcasa:favoritos")).toEqual(["canal3.gt", "canal7.gt"]);
  await contexto.close();
});

test("En un aparato nuevo, elegir canal en una pestaña no cambia el que suena en la otra", async ({ browser }) => {
  const contexto = await nuevoAparato(browser, "pc");
  const una = await contexto.newPage();
  const otra = await contexto.newPage();
  for (const page of [una, otra]) {
    await page.goto("/");
    await expect(page.locator(".live-card")).toHaveAttribute("aria-label", "En directo: Canal 7");
  }

  await pulsarCuandoResponda(una.locator(".casa-boton", { hasText: "Canal 3" }));
  await expect(una.locator(".live-card")).toHaveAttribute("aria-label", "En directo: Canal 3");
  await expect.poll(() => guardado(otra, "canalcasa:ultimo")).toMatchObject({ nombre: "Canal 3" });
  await otra.waitForTimeout(500);
  await expect(otra.locator(".live-card")).toHaveAttribute("aria-label", "En directo: Canal 7");
  await contexto.close();
});

test("Los favoritos de una versión vieja pasan a la nueva sin perderse", async ({ browser }) => {
  const contexto = await nuevoAparato(browser, "pc");
  // Antes se guardaba la posición del canal en la lista.
  await contexto.addInitScript(() => {
    if (!localStorage.getItem("canalcasa:favorites")) localStorage.setItem("canalcasa:favorites", "[2]");
  });
  const page = await contexto.newPage();
  await page.goto("/?vista=canales");
  await expect(estrella(page, "Canal 7")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => guardado(page, "canalcasa:favoritos")).toEqual(["canal7.gt"]);
  expect(await guardado(page, "canalcasa:favorites")).toEqual([2]);
  await contexto.close();
});

test("Con el almacenamiento bloqueado, los favoritos funcionan mientras dure la sesión", async ({ browser }) => {
  const contexto = await nuevoAparato(browser, "pc");
  await contexto.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("bloqueado", "SecurityError");
      },
    });
  });
  const page = await contexto.newPage();
  await page.goto("/?vista=canales");
  await marcar(page, "Canal 3");
  await marcar(page, "Canal 7");
  await expect(estrella(page, "Canal 3")).toHaveAttribute("aria-pressed", "true");
  await contexto.close();
});
