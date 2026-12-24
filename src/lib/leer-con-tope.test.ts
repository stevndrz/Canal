import { describe, expect, it, vi } from "vitest";
import { leerConTope } from "./leer-con-tope";

/** Un cuerpo que no acaba nunca, como una emisión `.ts` en directo. */
function sinFin(alCortar: () => void): Response {
  return new Response(
    new ReadableStream({
      pull: (salida) => salida.enqueue(new Uint8Array(1000).fill(0x47)),
      cancel: alCortar,
    }),
  );
}

describe("leerConTope", () => {
  it("lo que cabe llega entero, justo en el tope también", async () => {
    const { bytes, entero } = await leerConTope(new Response("señal"), 6);
    expect(bytes.toString("utf8")).toBe("señal");
    expect(entero).toBe(true);
    expect(await leerConTope(new Response(null), 10)).toEqual({ bytes: Buffer.alloc(0), entero: true });
  });

  it("lo que no cabe se corta, y se deja de descargar", async () => {
    const alCortar = vi.fn();
    const { bytes, entero } = await leerConTope(sinFin(alCortar), 4096);
    expect(bytes).toHaveLength(4096);
    expect(entero).toBe(false);
    expect(alCortar).toHaveBeenCalledTimes(1);
  });
});
