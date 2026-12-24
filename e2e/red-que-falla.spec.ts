import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { nuevoAparato, pulsarCuandoResponda } from "./aparatos";

/**
 * Un corte de internet no puede dejar la app rota después de que vuelva. En una
 * tele no hay F5: si «Reintentar» no arregla nada, toca desenchufarla.
 */

/** Corta la descarga de los trozos de código cuyo contenido cumpla `cual`, hasta que se diga. */
async function cortarCodigo(contexto: BrowserContext, cual: (codigo: string) => boolean) {
  const corte = { activo: true, veces: 0 };
  await contexto.route("**/_next/static/chunks/**", async (ruta) => {
    const respuesta = await ruta.fetch();
    if (corte.activo && cual(await respuesta.text())) {
      corte.veces += 1;
      return ruta.abort("connectionreset");
    }
    return ruta.fulfill({ response: respuesta });
  });
  return corte;
}

const abrirAjustes = (page: Page) =>
  pulsarCuandoResponda(page.getByRole("button", { name: "Ajustes", exact: true }).first());

test("Si el reproductor no se descarga se dice ya, y «Reintentar» lo arregla", async ({ browser }) => {
  const contexto = await nuevoAparato(browser, "pc");
  const page = await contexto.newPage();
  // El nombre del archivo cambia en cada compilación: hls.js se reconoce por un evento suyo.
  const corte = await cortarCodigo(contexto, (codigo) => codigo.includes("hlsManifestLoading"));
  let emisiones = 0;
  await contexto.route(/^https:\/\/.*\.m3u8/, (ruta) => {
    emisiones += 1;
    return ruta.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } });
  });

  await page.goto("/");
  const reintentar = page.locator(".live-card").getByRole("button", { name: "Reintentar" });
  // Muy por debajo de los 25 s que tarda el vigía del reproductor.
  await expect(reintentar).toBeVisible({ timeout: 15_000 });
  expect(corte.veces).toBeGreaterThan(0);
  expect(emisiones).toBe(0);

  corte.activo = false;
  await reintentar.click();
  await expect.poll(() => emisiones).toBeGreaterThan(0);
  await contexto.close();
});

test("Una pantalla que no se descargó se abre después de «Reintentar»", async ({ browser }) => {
  const contexto = await nuevoAparato(browser, "pc");
  const page = await contexto.newPage();
  const corte = await cortarCodigo(contexto, (codigo) => codigo.includes("Tamaño del texto"));
  await page.goto("/");
  await expect(page.locator(".live-card")).toBeVisible();
  await abrirAjustes(page);
  await expect(page.getByRole("heading", { name: "Algo se rompió" })).toBeVisible();

  corte.activo = false;
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.locator(".live-card")).toBeVisible();
  await abrirAjustes(page);
  await expect(page.getByRole("heading", { name: "Ajustes" })).toBeVisible();
  await contexto.close();
});

test("Sin internet, «Reintentar» no saca de la app; al volver, la arregla", async ({ browser }) => {
  const contexto = await nuevoAparato(browser, "tele");
  const page = await contexto.newPage();
  await page.goto("/?vista=home");
  await expect(page.locator(".live-card")).toBeVisible();
  await contexto.setOffline(true);
  await abrirAjustes(page);
  await expect(page.getByRole("heading", { name: "Algo se rompió" })).toBeVisible();

  // Recargar aquí acababa en la página de error del navegador, sin vuelta con el mando.
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByRole("heading", { name: "No hay internet" })).toBeVisible();
  await page.getByRole("button", { name: "Ir al inicio" }).click();
  await page.waitForTimeout(500);
  await expect(page.getByRole("heading", { name: "No hay internet" })).toBeVisible();

  await contexto.setOffline(false);
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.locator(".live-card, .reproductor-completo").first()).toBeVisible();
  await contexto.close();
});
