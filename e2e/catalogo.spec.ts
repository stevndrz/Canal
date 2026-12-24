import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { nuevoAparato, pulsarCuandoResponda } from "./aparatos";

/** Películas y Series con un TMDB de mentira (`tmdb-falso.mjs`) y servidores de vídeo de mentira. */

const PELICULA = "/peliculas/movie/tmdb-155";

test("Una dirección rara abre el catálogo, no un error", async ({ browser }) => {
  const contexto = await nuevoAparato(browser, "pc");
  const page = await contexto.newPage();
  // Repetido llega como array y tumbaba la pantalla; con decimales, TMDB contesta un error.
  await page.goto("/peliculas?genero=28&genero=35&q=&q=batman");
  await expect(page.locator(".media-card").first()).toBeVisible();
  await page.goto("/peliculas?orden=top&pagina=2.5");
  await expect(page.locator(".media-card", { hasText: "Película de prueba 200" })).toBeVisible();
  await contexto.close();
});

/** Atrás llega sin nombre, solo con el código de cada marca. El de Android, en `atras-android.spec.ts`. */
const teclaConCodigo = (page: Page, keyCode: number) =>
  page.evaluate((codigo) => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent("keydown", { keyCode: codigo, bubbles: true, cancelable: true }),
    );
  }, keyCode);

for (const [mando, codigo] of [["Samsung", 10009], ["LG", 461]] as const) {
  test(`Atrás con el mando de ${mando} cierra los géneros sin salir de Películas`, async ({ browser }) => {
    const contexto = await nuevoAparato(browser, "tele");
    const page = await contexto.newPage();
    await page.goto("/peliculas");
    await pulsarCuandoResponda(page.getByRole("button", { name: "Todos los géneros" }));
    await expect(page.locator(".genero-panel :focus")).toBeVisible();

    await teclaConCodigo(page, codigo);
    await expect(page.locator(".genero-panel")).toHaveCount(0);
    await page.waitForTimeout(500);
    expect(new URL(page.url()).pathname).toBe("/peliculas");
    // El foco vuelve al botón que lo abrió: sin él, el mando no tiene de dónde partir.
    await expect(page.getByRole("button", { name: "Todos los géneros" })).toBeFocused();
    await contexto.close();
  });
}

/** Servidores que se recargan sin fin, como la puerta antirrobot en una tele, hasta que se diga. */
async function servidoresEnBucle(contexto: BrowserContext, cuantos: number) {
  const bucle = { activo: true, vistos: new Set<string>() };
  await contexto.route(/^https:\/\//, (ruta) => {
    const { host } = new URL(ruta.request().url());
    if (ruta.request().resourceType() !== "document") return ruta.abort();
    bucle.vistos.add(host);
    const seRepite = bucle.activo && [...bucle.vistos].indexOf(host) < cuantos;
    const guion = seRepite ? "<script>setTimeout(() => location.reload(), 30)</script>" : "";
    return ruta.fulfill({ contentType: "text/html", body: `<p>servidor</p>${guion}` });
  });
  return bucle;
}

test("Un servidor que se saltó se puede volver a elegir", async ({ browser }) => {
  const contexto = await nuevoAparato(browser, "pc");
  const bucle = await servidoresEnBucle(contexto, 1);
  const page = await contexto.newPage();
  await page.goto(PELICULA);
  const primero = page.locator(".servidor").first();
  await expect(page.getByText("Se saltó 1 servidor.")).toBeVisible();
  await expect(primero).toHaveAttribute("aria-pressed", "false");

  // Ya funciona: a mano se le da otra oportunidad. Antes su botón no hacía nada.
  bucle.activo = false;
  await primero.click();
  await expect(primero).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Se saltó 1 servidor.")).toHaveCount(0);
  await contexto.close();
});

test("Si no cargó ninguno, se puede volver a intentar sin recargar la página", async ({ browser }) => {
  const contexto = await nuevoAparato(browser, "pc");
  const bucle = await servidoresEnBucle(contexto, 99);
  const page = await contexto.newPage();
  await page.goto(PELICULA);
  await expect(page.getByText("Ningún servidor llegó a cargar")).toBeVisible({ timeout: 20_000 });

  bucle.activo = false;
  await page.getByRole("button", { name: "Volver a intentarlo" }).click();
  await expect(page.locator(".servidor").first()).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".ficha-marco iframe")).toBeVisible();
  await contexto.close();
});
