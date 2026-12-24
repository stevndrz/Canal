import { describe, expect, it } from "vitest";
import { leerFiltro, leerPagina } from "./filtro-de-url";

describe("filtros del catálogo en la URL", () => {
  it("un parámetro repetido no rompe la página: vale el primero", () => {
    // `?q=ab&q=cd` llegaba como array y `q.trim()` tumbaba la pantalla entera.
    const filtro = leerFiltro({ q: ["ab", "cd"], genero: ["28", "35"], tipo: "tv" });
    expect(filtro).toMatchObject({ q: "ab", genero: "28", tipo: "tv" });
    expect(filtro.pagina).toBeUndefined();
  });

  it("solo pasa lo que el catálogo entiende", () => {
    expect(leerFiltro({ q: "batman", otro: "x" } as never)).not.toHaveProperty("otro");
  });

  it("la página es entera y no se sale de lo que acepta TMDB", () => {
    for (const [valor, pagina] of [
      [undefined, 1],
      ["", 1],
      ["hola", 1],
      ["3", 3],
      ["2.5", 2],
      ["0.5", 1],
      ["-4", 1],
      ["501", 500],
      ["Infinity", 500],
      ["1e9", 500],
    ] as const) {
      expect(leerPagina(valor), String(valor)).toBe(pagina);
    }
  });
});
