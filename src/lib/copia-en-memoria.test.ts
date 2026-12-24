import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Lo que `after` deja para cuando la respuesta ya salió. */
const pendientes = vi.hoisted(() => [] as (() => Promise<unknown>)[]);
vi.mock("next/server", () => ({ after: (tarea: () => Promise<unknown>) => void pendientes.push(tarea) }));
/** En un prerender, `io()` no se resuelve nunca. */
const io = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("next/cache", () => ({ io }));

const { crearCopias } = await import("./copia-en-memoria");

const MIN = 60_000;
const responder = () => Promise.all(pendientes.splice(0).map((tarea) => tarea()));

describe("crearCopias", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: 0 });
    pendientes.length = 0;
  });
  afterEach(() => vi.useRealTimers());

  const nuevas = () => crearCopias<string>({ frescaMs: 5 * MIN, utilMs: 60 * MIN, reintentoMs: MIN });

  it("en un prerender no descarga nada, ni deja guardado un fallo", async () => {
    const obtener = nuevas();
    const cargar = vi.fn(async () => "a");
    io.mockReturnValueOnce(new Promise(() => {}));
    void obtener("k", cargar);
    await new Promise((sigue) => setTimeout(sigue, 0));
    expect(cargar).not.toHaveBeenCalled();
    expect(await obtener("k", cargar)).toBe("a");
  });

  it("fresca: no vuelve a la red", async () => {
    const obtener = nuevas();
    const cargar = vi.fn(async () => "a");
    expect(await obtener("k", cargar)).toBe("a");
    vi.setSystemTime(4 * MIN);
    expect(await obtener("k", cargar)).toBe("a");
    expect(cargar).toHaveBeenCalledTimes(1);
    expect(pendientes).toHaveLength(0);
  });

  it("pasada: sirve la que hay sin esperar y la renueva después de responder", async () => {
    const obtener = nuevas();
    await obtener("k", async () => "vieja");
    vi.setSystemTime(6 * MIN);
    const cargar = vi.fn(async () => "nueva");
    expect(await obtener("k", cargar)).toBe("vieja");
    expect(cargar).not.toHaveBeenCalled();
    await responder();
    expect(await obtener("k", cargar)).toBe("nueva");
    expect(cargar).toHaveBeenCalledTimes(1);
  });

  it("demasiado vieja: espera a la nueva", async () => {
    const obtener = nuevas();
    await obtener("k", async () => "de anoche");
    vi.setSystemTime(61 * MIN);
    expect(await obtener("k", async () => "de hoy")).toBe("de hoy");
  });

  it("diez a la vez son una sola descarga", async () => {
    const obtener = nuevas();
    const cargar = vi.fn(async () => "a");
    expect(await Promise.all(Array.from({ length: 10 }, () => obtener("k", cargar)))).toEqual(Array(10).fill("a"));
    expect(cargar).toHaveBeenCalledTimes(1);
  });

  it("si falla, sigue la última buena y no insiste hasta pasado un rato", async () => {
    const obtener = nuevas();
    await obtener("k", async () => "buena");
    vi.setSystemTime(90 * MIN);
    const falla = vi.fn(async () => null);
    expect(await obtener("k", falla)).toBe("buena");
    expect(await obtener("k", falla)).toBe("buena");
    expect(falla).toHaveBeenCalledTimes(1);
    vi.setSystemTime(92 * MIN);
    expect(await obtener("k", async () => "otra vez")).toBe("otra vez");
  });

  it("sin copia y con error: `null`, y se vuelve a intentar pronto", async () => {
    const obtener = nuevas();
    const revienta = vi.fn(async () => {
      throw new Error("sin red");
    });
    expect(await obtener("k", revienta)).toBeNull();
    expect(await obtener("k", revienta)).toBeNull();
    expect(revienta).toHaveBeenCalledTimes(1);
    vi.setSystemTime(MIN);
    expect(await obtener("k", async () => "ya")).toBe("ya");
  });
});
