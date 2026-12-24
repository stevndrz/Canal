import { afterEach, describe, expect, it, vi } from "vitest";
import { fuentesDirectas } from "./stremio";

/** Un addon es un servicio de fuera: conteste lo que conteste, la ficha tiene que salir. */
function addon(respuesta: unknown) {
  vi.stubEnv("STREMIO_MANIFESTS", "https://addon.example/manifest.json");
  const salida = vi.fn(async (url: string) => Response.json(respuesta, { headers: { "x-url": url } }));
  vi.stubGlobal("fetch", salida);
  return salida;
}
const pedir = () => fuentesDirectas("movie", "tt0133093", 1, 1);

describe("fuentesDirectas", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("se queda con los enlaces directos, sin torrents ni repetidos", async () => {
    const salida = addon({
      streams: [
        { title: "Direct Link\nLatino 1080p", url: "https://video.example/a.mp4" },
        { url: "https://video.example/a.mp4" },
        { url: "magnet:?xt=x" },
        { url: "https://video.example/b.mp4", infoHash: "abc" },
        { url: "https://video.example/c.torrent?x=1" },
        { description: "Subtitulada", url: "https://video.example/d.m3u8" },
      ],
    });
    expect((await pedir()).map((s) => [s.label, s.url])).toEqual([
      ["Directo · Latino 1080p", "https://video.example/a.mp4"],
      ["Directo · Subtitulada", "https://video.example/d.m3u8"],
    ]);
    // Se admite la dirección tal como se copia de Stremio.
    expect(salida.mock.calls[0][0]).toBe("https://addon.example/stream/movie/tt0133093.json");
  });

  it("una respuesta rara da una lista vacía, no un error", async () => {
    for (const rara of [null, 7, [], { streams: null }, { streams: {} }, { streams: [null, 3, {}, { url: 5 }] }]) {
      addon(rara);
      expect(await pedir(), JSON.stringify(rara)).toEqual([]);
    }
  });
});
