import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { descargarLista } from "./descargar-lista";

const pedir = vi.fn<typeof fetch>();
const correcta = () => Response.json({
  canales: [["Noticias", 0, "", "https://tv.test/directo"]], total: 1,
  categorias: ["Noticias"], cuentas: [1],
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", pedir.mockReset());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("agota tres reintentos, se recupera al volver la red y deja de escuchar", async () => {
  const red = new EventTarget();
  const recibir = vi.fn();
  const agotada = vi.fn();
  pedir.mockRejectedValue(new Error("sin red"));
  descargarLista(recibir, agotada, red);
  await vi.advanceTimersByTimeAsync(11_999);
  expect(pedir).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(1);
  expect(agotada).toHaveBeenCalledOnce();
  pedir.mockResolvedValueOnce(correcta());
  red.dispatchEvent(new Event("online"));
  await vi.advanceTimersByTimeAsync(0);
  red.dispatchEvent(new Event("online"));
  expect(recibir).toHaveBeenCalledOnce();
  expect(pedir).toHaveBeenCalledTimes(5);
});

it("respeta Retry-After y descarta paquetes incompletos", async () => {
  const recibir = vi.fn();
  pedir.mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "10" } }))
    .mockResolvedValueOnce(Response.json({ canales: [] }))
    .mockResolvedValueOnce(correcta());
  descargarLista(recibir, vi.fn(), new EventTarget());
  await vi.advanceTimersByTimeAsync(9999);
  expect(pedir).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(3001);
  expect(recibir).toHaveBeenCalledOnce();
  expect(pedir).toHaveBeenCalledTimes(3);
});

it("sin AbortController ignora respuestas tardías y cancela al desmontar", async () => {
  vi.stubGlobal("AbortController", undefined);
  const recibir = vi.fn();
  let responder!: (r: Response) => void;
  pedir.mockImplementationOnce(() => new Promise<Response>((resolve) => { responder = resolve; }));
  const red = new EventTarget();
  const cerrar = descargarLista(recibir, vi.fn(), red);
  await vi.advanceTimersByTimeAsync(15_000);
  responder(correcta());
  await vi.advanceTimersByTimeAsync(0);
  cerrar();
  red.dispatchEvent(new Event("online"));
  await vi.runAllTimersAsync();
  expect(recibir).not.toHaveBeenCalled();
  expect(pedir).toHaveBeenCalledOnce();
});
