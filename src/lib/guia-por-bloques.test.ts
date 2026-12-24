import { describe, expect, it } from "vitest";
import { CANALES_POR_BLOQUE, GUIA_SIN_PEDIR, bloqueQueFalta, claveDe, juntarGuia } from "./guia-por-bloques";

const canales = Array.from({ length: 100 }, (_, i) => ({ name: `Canal ${i}` }));
const falta = () => true;

describe("bloqueQueFalta", () => {
  it("bajar fila a fila pide siempre el mismo bloque, no un canal cada vez", () => {
    const pedidos = new Set<string>();
    for (let fila = 0; fila < 30; fila++) pedidos.add(bloqueQueFalta(canales, fila - 6, fila + 9, falta)!.join());
    expect(pedidos.size).toBe(1);
    expect(bloqueQueFalta(canales, 0, 5, falta)).toHaveLength(CANALES_POR_BLOQUE);
  });

  it("con el primero ya recibido pasa al siguiente que se vea, y si no hay, a ninguno", () => {
    const recibidos = new Set(canales.slice(0, 40).map((c) => c.name));
    const queda = (nombre: string) => !recibidos.has(nombre);
    expect(bloqueQueFalta(canales, 34, 41, queda)![0]).toBe("Canal 40");
    expect(bloqueQueFalta(canales, 20, 39, queda)).toBeNull();
    // El último va corto y no se pide nada pasado el final.
    expect(bloqueQueFalta(canales, 95, 140, queda)).toHaveLength(20);
    expect(bloqueQueFalta([], 0, 5, falta)).toBeNull();
  });
});

describe("juntarGuia", () => {
  it("acumula franjas sin repetir el programa que cae entre las dos", () => {
    const una = juntarGuia(GUIA_SIN_PEDIR, ["A", "B"], 0, 2, [[[0, 10, "uno"], [10, 30, "dos"]], []]);
    const dos = juntarGuia(una, ["A"], 20, 2, [[[10, 30, "dos"], [30, 40, "tres"]]]);
    expect(dos.programas.get("A")!.map((p) => p.titulo)).toEqual(["uno", "dos", "tres"]);
    expect(dos.recibidas).toEqual(new Set([claveDe("A", 0, 2), claveDe("B", 0, 2), claveDe("A", 20, 2)]));
  });

  it("no cambia la lista de un canal del que no llega nada nuevo: su fila no se repinta", () => {
    const una = juntarGuia(GUIA_SIN_PEDIR, ["A"], 0, 2, [[[0, 10, "uno"]]]);
    const otra = juntarGuia(una, ["A", "B"], 5, 2, [[[0, 10, "uno"]]]);
    expect(otra.programas.get("A")).toBe(una.programas.get("A"));
    // Una respuesta corta deja al canal como recibido y sin programas.
    expect(otra.recibidas.has(claveDe("B", 5, 2))).toBe(true);
  });
});
