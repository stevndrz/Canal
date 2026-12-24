import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const MIN = 60_000;
/** 21 ago 2026, 18:00 UTC. */
const LAS_SEIS = Date.UTC(2026, 7, 21, 18, 0);

const LISTA = `#EXTM3U x-tvg-url="https://lista.example/guia.xml"
#EXTINF:-1 tvg-id="Canal3.gt@SD" group-title="General",Canal 3
https://emision.example/3.m3u8
#EXTINF:-1 tvg-id="Canal7.gt@SD" group-title="General",Canal 7
https://emision.example/7.m3u8`;

const programa = (inicio: string, fin: string, titulo: string) =>
  `<programme channel="Canal3.gt" start="${inicio}" stop="${fin}"><title>${titulo}</title></programme>`;
const GUIA = `<tv><channel id="Canal3.gt"><display-name>Canal 3</display-name></channel>
${programa("20260821170000", "20260821180200", "Noticiero")}${programa("20260821180200", "20260821190000", "Película")}</tv>`;

describe("paqueteDeCanales", () => {
  let red: Record<string, () => Response>;
  const pedidas: string[] = [];
  let paqueteDeCanales: typeof import("./lista-canales").paqueteDeCanales;
  const programaDe = ({ paquete }: Awaited<ReturnType<typeof paqueteDeCanales>>) =>
    (paquete.canales.find(([nombre]) => nombre === "Canal 3")?.[4] as { currentProgram?: string } | undefined)?.currentProgram;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: LAS_SEIS });
    vi.stubEnv("M3U_URL", "https://lista.example/lista.m3u");
    vi.stubEnv("EPG_URL", "");
    pedidas.length = 0;
    red = { "lista.m3u": () => new Response(LISTA), "guia.xml.gz": () => new Response(GUIA) };
    vi.stubGlobal("fetch", async (url: string) => {
      pedidas.push(url);
      return red[url.split("/").pop()!]?.() ?? new Response("", { status: 503 });
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.resetModules();
    ({ paqueteDeCanales } = await import("./lista-canales"));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("lleva lo que dan ahora aunque la guía de la lista esté caída, y no pide el respaldo", async () => {
    const listo = await paqueteDeCanales();
    expect(listo.paquete.total).toBe(2);
    expect(programaDe(listo)).toBe("Noticiero");
    expect(pedidas.some((url) => url.includes("open-epg"))).toBe(false);
  });

  it("no rehace nada entre visitas, y a los cinco minutos mira otra vez qué dan", async () => {
    const primero = await paqueteDeCanales();
    vi.setSystemTime(LAS_SEIS + 4 * MIN);
    expect(await paqueteDeCanales()).toBe(primero);
    vi.setSystemTime(LAS_SEIS + 5 * MIN);
    const despues = await paqueteDeCanales();
    expect(programaDe(despues)).toBe("Película");
    expect(despues.etag).not.toBe(primero.etag);
  });

  it("sin lista no se queda vacío: en la visita siguiente ya salen los canales", async () => {
    const lista = red["lista.m3u"];
    red["lista.m3u"] = () => new Response("", { status: 500 });
    expect((await paqueteDeCanales()).paquete.canales).toHaveLength(0);
    red["lista.m3u"] = lista;
    expect((await paqueteDeCanales()).paquete.canales).toHaveLength(2);
  });

  it("si la lista falla más tarde, sigue la última buena", async () => {
    await paqueteDeCanales();
    red["lista.m3u"] = () => new Response("#EXTM3U\n");
    vi.setSystemTime(LAS_SEIS + 120 * MIN);
    expect((await paqueteDeCanales()).paquete.canales).toHaveLength(2);
  });
});
