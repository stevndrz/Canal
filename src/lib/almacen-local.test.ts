import { afterEach, describe, expect, it, vi } from "vitest";
import {
  alternarEn,
  guardarLocal,
  interpretarLista,
  interpretarObjeto,
  leerLocal,
  ponerDelante,
  suscribirLocal,
} from "./almacen-local";

/** Un navegador de mentira: lo justo de `window` que usa el almacén. */
function navegador() {
  const datos = new Map<string, string>();
  const estado = { cerrado: false };
  const ventana = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: (clave: string) => datos.get(clave) ?? null,
      setItem: (clave: string, valor: string) => {
        if (estado.cerrado) throw new Error("QuotaExceededError");
        datos.set(clave, valor);
      },
    },
  });
  vi.stubGlobal("window", ventana);
  /** Lo que ve esta pestaña cuando escribe otra. */
  const otraPestanaEscribe = (clave: string, valor: string) => {
    datos.set(clave, valor);
    ventana.dispatchEvent(Object.assign(new Event("storage"), { key: clave }));
  };
  return { datos, estado, otraPestanaEscribe };
}

afterEach(() => vi.unstubAllGlobals());

describe("almacén de este aparato", () => {
  it("avisa a quien mira cuando cambia aquí y cuando cambia otra pestaña", () => {
    const { otraPestanaEscribe } = navegador();
    const avisos: (string | null)[] = [];
    const dejar = suscribirLocal(() => avisos.push(leerLocal("lista")));

    guardarLocal("lista", ["a"]);
    otraPestanaEscribe("lista", '["a","b"]');
    expect(avisos).toEqual(['["a"]', '["a","b"]']);

    dejar();
    guardarLocal("lista", []);
    expect(avisos).toHaveLength(2);
  });

  it("cambiar parte de lo guardado ahora, no de lo que había al abrir la pestaña", () => {
    // El fallo: la segunda pestaña escribía su copia entera y borraba el favorito de la primera.
    const { datos, otraPestanaEscribe } = navegador();
    const alternar = (clave: string) =>
      guardarLocal("favoritos", alternarEn(interpretarLista<string>(leerLocal("favoritos")) ?? [], clave));
    alternar("canal3.gt");
    otraPestanaEscribe("favoritos", '["canal3.gt","tn23.gt"]');
    alternar("canal7.gt");
    expect(datos.get("favoritos")).toBe('["canal3.gt","tn23.gt","canal7.gt"]');
  });

  it("con el almacenamiento lleno la sesión sigue, y deja de hacerlo en cuanto se puede guardar", () => {
    const { datos, estado, otraPestanaEscribe } = navegador();
    guardarLocal("lista", ["vieja"]);
    estado.cerrado = true;
    guardarLocal("lista", ["nueva"]);
    expect(leerLocal("lista")).toBe('["nueva"]');
    expect(datos.get("lista")).toBe('["vieja"]');

    estado.cerrado = false;
    guardarLocal("lista", ["otra"]);
    expect(datos.get("lista")).toBe('["otra"]');

    // Lo que quedó solo en memoria no tapa lo que otra pestaña sí consiguió guardar.
    estado.cerrado = true;
    guardarLocal("lista", ["en memoria"]);
    otraPestanaEscribe("lista", '["de la otra"]');
    expect(leerLocal("lista")).toBe('["de la otra"]');
  });

  it("sin `localStorage` no revienta", () => {
    vi.stubGlobal("window", Object.defineProperty(new EventTarget(), "localStorage", {
      get: () => {
        throw new Error("SecurityError");
      },
    }));
    expect(leerLocal("bloqueada")).toBeNull();
    guardarLocal("bloqueada", ["a"]);
    expect(leerLocal("bloqueada")).toBe('["a"]');
  });
});

describe("listas guardadas", () => {
  it("alternar quita o pone, sin tocar la original", () => {
    const lista = ["a", "b"];
    expect(alternarEn(lista, "a")).toEqual(["b"]);
    expect(alternarEn(lista, "c")).toEqual(["a", "b", "c"]);
    expect(lista).toEqual(["a", "b"]);
  });

  it("el recién usado va delante, sin repetir y con tope", () => {
    expect(ponerDelante(["a", "b", "c"], "c", 3)).toEqual(["c", "a", "b"]);
    expect(ponerDelante(["a", "b", "c"], "d", 3)).toEqual(["d", "a", "b"]);
    const lista = ["a", "b"];
    expect(ponerDelante(lista, "a", 3)).toBe(lista);
  });

  it("la basura de otra versión se ignora", () => {
    expect(interpretarLista(null)).toBeNull();
    expect(interpretarLista("{no es json")).toBeNull();
    expect(interpretarLista('{"a":1}')).toBeNull();
    expect(interpretarLista("[1,2]")).toEqual([1, 2]);
  });

  it("un objeto guardado por una versión vieja conserva los valores de serie que no traía", () => {
    const inicial = { calidad: "auto", sonido: true };
    expect(interpretarObjeto(null, inicial)).toBe(inicial);
    expect(interpretarObjeto('{"sonido":false}', inicial)).toEqual({ calidad: "auto", sonido: false });
    for (const basura of ["7", '"hola"', "null", "[1]", "{roto"]) {
      expect(interpretarObjeto(basura, inicial)).toBe(inicial);
    }
  });
});
