import { serverConfig } from "@/lib/config.server";
import type { MediaType } from "@/lib/catalog/types";
import type { ServidorStream } from "./types";

/**
 * Enlaces directos de addons de Stremio (`STREMIO_MANIFESTS`): en nuestro `<video>`, sin anuncios.
 * Sin la variable no sale a la red. Los torrents se descartan: el navegador no los reproduce.
 */

const PLAZO_MS = 8000;
/** Tope de servidores añadidos: los addons pueden traer docenas por título. */
const MAX_SERVIDORES = 6;

/** Lo escribe un servicio de fuera: nada se da por hecho, ni que `streams` sea una lista. */
interface StreamStremio {
  title?: unknown;
  description?: unknown;
  /** Enlace directo http(s); si viene `infoHash` es un torrent y se descarta. */
  url?: unknown;
  infoHash?: unknown;
}

function etiquetaDe(stream: StreamStremio, indice: number): string {
  // Los addons ponen «Addon\nTítulo\nCalidad» en el title: nos quedamos con
  // la línea más útil (la primera no vacía tras el nombre del addon).
  const texto = [stream.title, stream.description].find((valor) => typeof valor === "string") ?? "";
  const lineas = `${texto}`
    .split("\n")
    .map((linea) => linea.trim())
    .filter(Boolean);
  const util = lineas.find((linea) => !/^direct\s*link$/i.test(linea)) ?? "Directo";
  const corta = util.length > 28 ? `${util.slice(0, 27)}…` : util;
  return lineas.length > 0 ? corta : `Directo ${indice + 1}`;
}

/** ¿Hay manifiestos configurados? Evita trabajo y llamadas si no. */
export function stremioActivo(): boolean {
  return serverConfig().stremioManifestos.trim().length > 0;
}

/** En paralelo; un fallo da lista vacía: es un complemento, nunca un requisito. */
export async function fuentesDirectas(
  type: MediaType,
  imdbId: string | null,
  temporada: number,
  episodio: number
): Promise<ServidorStream[]> {
  const manifiestos = serverConfig()
    .stremioManifestos.split(",")
    // La dirección que se copia de Stremio acaba en `/manifest.json`.
    .map((url) => url.trim().replace(/\/(manifest\.json)?$/, ""))
    .filter(Boolean);
  if (manifiestos.length === 0 || !imdbId) return [];

  const imdb = imdbId.startsWith("tt") ? imdbId : `tt${imdbId}`;
  const ruta =
    type === "movie"
      ? `/stream/movie/${imdb}.json`
      : `/stream/series/${imdb}:${temporada}:${episodio}.json`;

  const respuestas = await Promise.allSettled(
    manifiestos.map(async (base) => {
      const response = await fetch(`${base}${ruta}`, {
        signal: AbortSignal.timeout(PLAZO_MS),
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const datos = (await response.json()) as { streams?: unknown } | null;
      return Array.isArray(datos?.streams) ? (datos.streams as (StreamStremio | null)[]) : [];
    })
  );

  const vistas = new Set<string>();
  const servidores: ServidorStream[] = [];

  for (const resultado of respuestas) {
    if (resultado.status !== "fulfilled") continue;
    for (const stream of resultado.value) {
      if (servidores.length >= MAX_SERVIDORES) return servidores;
      // Solo HTTP directo: los torrents (infoHash) no son reproducibles aquí.
      if (typeof stream?.url !== "string" || stream.infoHash || !/^https?:\/\//i.test(stream.url)) continue;
      if (/\.torrent($|\?)/i.test(stream.url)) continue;
      if (vistas.has(stream.url)) continue;
      vistas.add(stream.url);

      servidores.push({
        id: `directo-${servidores.length + 1}`,
        label: `Directo · ${etiquetaDe(stream, servidores.length)}`,
        url: stream.url,
        tipo: "video",
      });
    }
  }
  return servidores;
}
