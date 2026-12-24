import { expect, test, type Browser } from "@playwright/test";
import { nuevoAparato, pulsarCuandoResponda, type NombreAparato } from "./aparatos";

/**
 * Los controles de la película se esconden solos mientras se ve y vuelven con cualquier gesto. El
 * reloj se reiniciaba con cada segundo de vídeo, así que la barra no se iba nunca de encima.
 */

async function viendoCoco(browser: Browser, cual: NombreAparato) {
  const contexto = await nuevoAparato(browser, cual);
  const page = await contexto.newPage();
  await page.goto("/?vista=fuente");
  await pulsarCuandoResponda(page.locator(".atv-play-central"));
  const video = page.locator("video");
  const avanzo = (segundo: number) =>
    expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(segundo);
  await avanzo(0.3);
  return {
    contexto,
    page,
    avanzo,
    video,
    pausado: () => video.evaluate((v: HTMLVideoElement) => v.paused),
    escondida: page.locator(".atv.atv-oculto"),
    aLaVista: page.locator(".atv.atv-activo"),
  };
}

test("Tele: la barra se va sola, el mando la trae de vuelta y en pausa se queda", async ({ browser }) => {
  const { contexto, page, escondida, aLaVista, pausado, video } = await viendoCoco(browser, "tele");
  await expect(aLaVista).toBeVisible();
  await expect(escondida).toBeVisible({ timeout: 6_000 });
  expect(await pausado()).toBe(false);

  // Escondida, el mando sigue mandando: → adelanta y enseña por dónde va.
  const antes = await video.evaluate((v: HTMLVideoElement) => v.currentTime);
  await page.keyboard.press("ArrowRight");
  await expect(aLaVista).toBeVisible();
  expect(await video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(antes + 5);

  // OK pausa, y en pausa no se esconde por mucho que se espere.
  await page.keyboard.press("Enter");
  await expect.poll(pausado).toBe(true);
  await page.waitForTimeout(4_000);
  await expect(aLaVista).toBeVisible();

  await page.keyboard.press("Enter");
  await expect.poll(pausado).toBe(false);
  await expect(escondida).toBeVisible({ timeout: 6_000 });
  await contexto.close();
});

test("PC: la barra se va con el ratón quieto, y con un menú abierto se queda", async ({ browser }) => {
  const { contexto, page, escondida, aLaVista, pausado } = await viendoCoco(browser, "pc");
  await expect(escondida).toBeVisible({ timeout: 6_000 });
  // Quieto de verdad: el navegador no la vuelve a enseñar por su cuenta.
  await page.waitForTimeout(1_500);
  await expect(escondida).toBeVisible();

  await page.mouse.move(800, 500);
  await page.mouse.move(820, 510);
  await expect(aLaVista).toBeVisible();
  await page.getByRole("button", { name: "Subtítulos" }).click();
  await page.waitForTimeout(4_000);
  await expect(page.getByRole("menuitemradio", { name: "Español" })).toBeVisible();
  await expect(aLaVista).toBeVisible();

  await page.getByRole("menuitemradio", { name: "Español" }).click();
  // Con la barra, los subtítulos van por encima de ella; sin ella, bajan.
  const subtitulo = page.locator(".atv-subtitulo");
  const barra = page.locator(".atv-barra");
  await expect(subtitulo).toBeVisible({ timeout: 10_000 });
  await page.mouse.move(800, 500);
  await page.mouse.move(820, 510);
  await expect(aLaVista).toBeVisible();
  const arriba = (await subtitulo.boundingBox())!;
  expect(arriba.y + arriba.height).toBeLessThanOrEqual((await barra.boundingBox())!.y);
  await expect(escondida).toBeVisible({ timeout: 6_000 });
  expect((await subtitulo.boundingBox())!.y).toBeGreaterThan(arriba.y);
  expect(await pausado()).toBe(false);
  await contexto.close();
});

test("iPhone: tocar la película enseña y esconde la barra, sin pausarla", async ({ browser }) => {
  const { contexto, page, escondida, aLaVista, pausado, video } = await viendoCoco(browser, "iphone");
  await expect(escondida).toBeVisible({ timeout: 6_000 });
  await video.tap({ position: { x: 40, y: 60 } });
  await expect(aLaVista).toBeVisible();
  // Más seguidos serían un doble toque, que es pantalla completa.
  await page.waitForTimeout(700);
  await video.tap({ position: { x: 40, y: 60 } });
  await expect(escondida).toBeVisible({ timeout: 1_000 });
  expect(await pausado()).toBe(false);
  await contexto.close();
});
