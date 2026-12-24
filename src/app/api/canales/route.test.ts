import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "./route";

const lista = "#EXTM3U\n#EXTINF:-1,Noticias\nhttps://tv.test/noticias.m3u8\n";
const vacia = "#EXTM3U\n";
const descargar = vi.fn<typeof fetch>();

function pedir(etag?: string) {
  return GET(new Request("https://casa.test/api/canales", {
    headers: etag ? { "If-None-Match": etag } : {},
  }));
}

beforeEach(() => {
  vi.stubEnv("EPG_URL", "no");
  vi.stubGlobal("fetch", descargar.mockReset());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("conserva la lista y su ETag si la actualización viene sin canales", async () => {
  vi.stubEnv("M3U_URL", "https://tv.test/uno");
  vi.useFakeTimers({ toFake: ["Date"], now: 0 });
  descargar.mockResolvedValueOnce(new Response(lista)).mockResolvedValueOnce(new Response(vacia));
  const inicial = await pedir();
  expect(inicial.status).toBe(200);
  const etag = inicial.headers.get("etag");
  expect(etag).toBeTruthy();
  // El borde la manda como débil.
  expect((await pedir(`W/${etag}`)).status).toBe(304);
  vi.setSystemTime(6 * 60_000);
  expect((await pedir(etag!)).status).toBe(304);
  expect(descargar).toHaveBeenCalledTimes(2);
});

it("sin respaldo del mismo origen devuelve 502 y vuelve a intentar en la siguiente petición", async () => {
  vi.stubEnv("M3U_URL", "https://tv.test/dos");
  descargar.mockResolvedValueOnce(new Response(lista))
    .mockResolvedValueOnce(new Response(vacia))
    .mockResolvedValueOnce(new Response(lista));
  expect((await pedir()).status).toBe(200);
  vi.stubEnv("M3U_URL", "https://tv.test/tres");
  const fallo = await pedir();
  expect(fallo.status).toBe(502);
  expect(fallo.headers.get("cache-control")).toBe("no-store");
  expect((await pedir()).status).toBe(200);
  expect(descargar).toHaveBeenCalledTimes(3);
});
