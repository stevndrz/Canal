import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { nuevoAparato, pulsarCuandoResponda } from "./aparatos";

/**
 * Atrás en la app de Android de la tele cierra SOLO lo que está encima. La app lo fabrica y lo lanza
 * en `window`, donde no hay captura que valga: cerraba la guía y además salía a Inicio. Ver
 * `src/lib/teclas-de-android.ts`.
 */

/** El guion que ejecuta la app, sacado de su código para que las dos mitades no se separen. */
const kotlin = readFileSync("empaque/android/app/src/main/java/casa/canalcasa/tv/MainActivity.kt", "utf8");
const guionDeAtras = /fun alPulsarAtras\(\)[\s\S]*?"""([\s\S]*?)"""/.exec(kotlin)?.[1].trim() ?? "";

/** Devuelve si la página lo atendió: si no, la app vuelve en el historial o se cierra. */
const atras = (page: Page): Promise<boolean> => page.evaluate(guionDeAtras);

/** La versión 1.0.0, ya instalada en la tele: no se puede cancelar ni espera respuesta. */
const atrasDeLaPrimeraVersion = (page: Page) =>
  page.evaluate(() => {
    const opciones = { key: "Escape", code: "Escape", keyCode: 27, which: 27, bubbles: true };
    window.dispatchEvent(new KeyboardEvent("keydown", opciones));
    window.dispatchEvent(new KeyboardEvent("keyup", opciones));
    return true;
  });

interface Caso {
  que: string;
  ruta: string;
  /** Lo que se abre encima y Atrás tiene que cerrar. */
  encima: (page: Page) => ReturnType<Page["locator"]>;
  abrir: (page: Page) => Promise<void>;
  /** La pantalla de debajo, que tiene que seguir ahí. */
  debajo: (page: Page) => ReturnType<Page["locator"]>;
}

const CASOS: Caso[] = [
  {
    que: "la guía a pantalla completa",
    ruta: "/",
    encima: (page) => page.locator(".guia-tv"),
    abrir: async (page) => {
      await expect(page.locator(".reproductor-completo")).toBeVisible();
      await page.keyboard.press("Enter");
    },
    debajo: (page) => page.locator(".reproductor-completo"),
  },
  {
    que: "una sección abierta en Canales",
    ruta: "/?vista=canales",
    encima: (page) => page.locator(".livetv-volver"),
    abrir: (page) => pulsarCuandoResponda(page.getByRole("button", { name: /^Ver los/ }).first()),
    debajo: (page) => page.locator(".livetv-row").first(),
  },
  {
    que: "la hoja para crear una sala",
    ruta: "/?vista=fuente",
    encima: (page) => page.getByRole("dialog"),
    abrir: (page) => pulsarCuandoResponda(page.getByRole("button", { name: "Crear sala" })),
    debajo: (page) => page.getByRole("heading", { name: "Nuestras películas" }),
  },
  {
    que: "la película en grande",
    ruta: "/?vista=fuente",
    encima: (page) => page.locator(".cine-teatro.is-inmersivo"),
    abrir: (page) => pulsarCuandoResponda(page.locator(".atv-play-central")),
    debajo: (page) => page.getByRole("heading", { name: "Nuestras películas" }),
  },
  {
    que: "una pregunta de Ajustes",
    ruta: "/?vista=ajustes",
    encima: (page) => page.locator(".ui-confirmacion"),
    abrir: (page) => pulsarCuandoResponda(page.getByRole("button", { name: /^Borrar/ }).first()),
    debajo: (page) => page.getByRole("heading", { name: "Ajustes" }),
  },
  {
    que: "los géneros de Películas",
    ruta: "/peliculas",
    encima: (page) => page.locator(".genero-panel"),
    abrir: (page) => pulsarCuandoResponda(page.getByRole("button", { name: "Todos los géneros" })),
    debajo: (page) => page.getByRole("heading", { name: "Películas", exact: true }),
  },
];

const VERSIONES = [
  { cual: "la app de Android", pulsar: atras },
  { cual: "la primera versión de la app", pulsar: atrasDeLaPrimeraVersion },
];

for (const { cual, pulsar } of VERSIONES) {
  for (const { que, ruta, encima, abrir, debajo } of CASOS) {
    test(`Atrás de ${cual} cierra ${que}, no la pantalla entera`, async ({ browser }) => {
      const contexto = await nuevoAparato(browser, "teleAndroid");
      await contexto.addInitScript(() => localStorage.setItem("canalcasa:favoritos", '["canal3.gt"]'));
      const page = await contexto.newPage();
      await page.goto(ruta);
      await abrir(page);
      await expect(encima(page)).toBeVisible();

      expect(await pulsar(page)).toBe(true);
      await expect(encima(page)).toHaveCount(0);
      await page.waitForTimeout(400);
      await expect(debajo(page)).toBeVisible();
      await contexto.close();
    });
  }
}

test("Atrás deshace el camino paso a paso: ficha, Películas, Inicio y fuera", async ({ browser }) => {
  const contexto = await nuevoAparato(browser, "teleAndroid");
  await contexto.addInitScript(() => {
    Object.assign(window, { CanalCasaAndroid: { salir: () => Object.assign(window, { salio: true }) } });
  });
  const page = await contexto.newPage();
  const salio = () => page.evaluate(() => "salio" in window);
  // Al cambiar de ruta, la pantalla anterior se queda oculta en el documento (`<Activity>`).
  const alaVista = (selector: string) => page.locator(selector).filter({ visible: true }).first();
  await page.goto("/?vista=home");
  await expect(alaVista(".live-card")).toBeVisible();

  await page.getByRole("link", { name: "Películas" }).first().click();
  await expect(page).toHaveURL(/\/peliculas$/);
  await pulsarCuandoResponda(alaVista(".media-card"));
  // En la tele la ficha se abre con la película en grande.
  await expect(alaVista(".ficha-cine")).toBeVisible();

  expect(await atras(page)).toBe(true);
  await expect(alaVista(".ficha-cine")).toHaveCount(0);
  await expect(page).toHaveURL(/\/peliculas\/movie\//);

  expect(await atras(page)).toBe(true);
  await expect(page).toHaveURL(/\/peliculas$/);
  await expect(alaVista(".media-card")).toBeVisible();

  expect(await atras(page)).toBe(true);
  await expect(alaVista(".live-card")).toBeVisible();
  expect(await salio()).toBe(false);

  expect(await atras(page)).toBe(true);
  expect(await salio()).toBe(true);
  await contexto.close();
});

test("Una página que no atiende Atrás se lo dice a la app, para que pueda salir", async ({ browser }) => {
  const contexto = await nuevoAparato(browser, "teleAndroid");
  const page = await contexto.newPage();
  // Como la de «sin conexión» que enseña Android: ahí no hay nada nuestro escuchando.
  await page.goto("about:blank");
  expect(await atras(page)).toBe(false);
  await contexto.close();
});
