import { describe, expect, it } from "vitest";
import type { CardItem } from "./media-item";
import { interpretarMiLista, tarjetasAlDia } from "./mi-lista";

const tarjeta = (key: string, title = key): CardItem => ({ key, title, backdrop: null, poster: null, meta: "Película" });

describe("Mi lista guardada en el aparato", () => {
  it("junta las claves con sus tarjetas, en el orden en que se guardaron", () => {
    const lista = interpretarMiLista('["a","b"]', JSON.stringify({ b: tarjeta("b", "Película B") }));
    expect([...lista.keys()]).toEqual(["a", "b"]);
    expect(lista.get("a")).toBeNull();
    expect(lista.get("b")?.title).toBe("Película B");
  });

  it("lo guardado con la versión anterior, sin tarjetas, sigue en la lista", () => {
    expect([...interpretarMiLista('["movie-tmdb-550"]', null).keys()]).toEqual(["movie-tmdb-550"]);
  });

  it("una tarjeta rota no se enseña ni quita el título de la lista", () => {
    const lista = interpretarMiLista('["a","b","constructor"]', '{"a":{"poster":"/x.jpg"},"b":null}');
    expect([...lista.entries()]).toEqual([["a", null], ["b", null], ["constructor", null]]);
    expect(interpretarMiLista("basura", "[1,2]").size).toBe(0);
  });

  it("se guarda la tarjeta nueva y se olvida la de lo que ya no está", () => {
    const lista = interpretarMiLista('["a","b"]', JSON.stringify({ a: tarjeta("a", "Vieja"), quitada: tarjeta("quitada") }));
    expect(tarjetasAlDia(lista, [tarjeta("b"), tarjeta("de-otra-fila")])).toEqual({ a: tarjeta("a", "Vieja"), b: tarjeta("b") });
    expect(tarjetasAlDia(lista, [tarjeta("a", "Nueva")]).a.title).toBe("Nueva");
  });
});
