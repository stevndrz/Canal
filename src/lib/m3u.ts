import * as iptvParser from "iptv-playlist-parser";
import { classifyChannel, compareByCategory, priorityRank } from "./categories";
import { temaDeCanal } from "./temas";
import { paisDeCanal } from "./origenes";
import { normalizeText } from "./text";
import { findLogoUrl } from "./logos";
import type { Channel } from "./types";
import { serverConfig } from "@/lib/config.server";
import { paraRegistro } from "./url-segura";
import { fuenteOficial } from "./fuentes-oficiales";

/** Lo que produce el parseo, sin `id` ni EPG (la guía es otra fuente y puede fallar sola). */
/**
 * Sin `id` (es la posición) ni `number` (lo pone `desempaquetarCanales`). `tvgId`, `tema` y
 * `pais` no llegan al navegador como campos; `category` sigue siendo la de numeración.
 */
export type ParsedChannel = Omit<Channel, "id" | "number"> & {
  tvgId: string;
  /** De qué va, según `group-title` y, si no lo dice, el nombre. Ver `temas.ts`. */
  tema: string;
  /** Código ISO de dos letras, o vacío. Ver `origenes.ts`. */
  pais: string;
};

export interface M3uPlaylist {
  channels: ParsedChannel[];
  epgUrl: string | null;
}

/** Forma laxa: cada lista M3U trae un subconjunto distinto de atributos. */
type RawM3uChannel = {
  name?: string;
  title?: string;
  url?: string;
  logo?: string;
  group?: string | { title?: string };
  tvg?: {
    id?: string;
    name?: string;
    logo?: string;
    language?: string;
    country?: string;
  };
};

const ADULT_CONTENT = /\b(xxx|adult|porn|erotic|erotico|hentai|playboy)\b/i;

/**
 * Solo `http(s)`: la URL la escribe quien controla la lista y acaba en `video.src`.
 * Los descartados (rtmp, rtsp…) no los reproduce ningún navegador.
 */
const ESQUEMA_REPRODUCIBLE = /^https?:\/\//i;

/** Sin tope, un origen que no responde cuelga la función y la página no se pinta. */
const M3U_TIMEOUT_MS = 8000;

/** Cuánto se reutiliza la lista ya interpretada antes de volver a descargarla. */
const PLAYLIST_CACHE_MS = 5 * 60 * 1000;

/** El tiempo solo no protege: un cuerpo enorme agota la memoria antes. La de por defecto son 1,6 MB. */
const MAX_M3U_BYTES = 20 * 1024 * 1024;

export function getM3uSourceUrl(): string {
  return serverConfig().m3uUrl;
}

/**
 * Next corta los `fetch` pendientes al terminar el prerender: no es un fallo y no se registra.
 * Se compara el `digest` como texto para no depender de una ruta interna de Next.
 */
function esRechazoDePrerenderCompletado(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    (error as { digest?: unknown }).digest === "HANGING_PROMISE_REJECTION"
  );
}

async function fetchM3uText(): Promise<string | null> {
  const source = getM3uSourceUrl();
  try {
    // `no-store`: la caché de Next descarta respuestas de más de 2 MB; la guarda `loadM3uPlaylist()`.
    const response = await fetch(source, {
      cache: "no-store",
      signal: AbortSignal.timeout(M3U_TIMEOUT_MS),
    });
    if (response.ok) {
      const declarado = Number(response.headers.get("content-length") || 0);
      if (declarado && declarado > MAX_M3U_BYTES) {
        console.error(
          `❌ Lista M3U descartada por tamaño (${Math.round(declarado / 1024 / 1024)} MB) — ${paraRegistro(source)}`
        );
        return null;
      }
      // Y otra vez con el cuerpo ya leído: `content-length` puede faltar o
      // mentir, así que la comprobación de verdad es esta.
      const texto = await response.text();
      if (texto.length > MAX_M3U_BYTES) {
        console.error(
          `❌ Lista M3U descartada por tamaño (${Math.round(texto.length / 1024 / 1024)} MB) — ${paraRegistro(source)}`
        );
        return null;
      }
      return texto;
    }
    console.error(`❌ La lista M3U respondió HTTP ${response.status} — ${paraRegistro(source)}`);
  } catch (error) {
    if (esRechazoDePrerenderCompletado(error)) return null;
    const reason =
      error instanceof Error && error.name === "TimeoutError"
        ? `no respondió en ${M3U_TIMEOUT_MS / 1000}s`
        : String(error);
    console.error(`❌ Error descargando la lista M3U (${reason}) — ${paraRegistro(source)}`);
  }
  return null;
}

/** La guía XMLTV que algunas listas declaran en la primera línea (`url-tvg=`). */
export function extractEpgUrl(m3uText: string): string | null {
  const headerLine = m3uText.split("\n", 1)[0] ?? "";
  const match = headerLine.match(/\b(?:url-tvg|x-tvg-url|tvg-url)="([^"]+)"/i);
  if (!match) return null;
  // Varias URLs separadas por coma: usamos la primera.
  return match[1].split(",")[0]?.trim() || null;
}

function getParser() {
  return (
    iptvParser.parse ||
    (iptvParser as unknown as { default?: typeof iptvParser.parse }).default ||
    iptvParser
  );
}

function getGroupTitle(item: RawM3uChannel): string {
  if (typeof item.group === "string") return item.group;
  return item.group?.title ?? "";
}

/** Etiquetas de calidad/códec que las listas pegan al final del nombre. */
const QUALITY_TAG = /(?:fhd|uhd|4k|8k|hd|sd|hevc|h\.?26[45]|x26[45]|av1|\d{2,3}\s?fps)/;

/** Restos de atributos colados en el nombre por una línea `#EXTINF` mal partida (pasa en el gist). */
const SPILLED_ATTRIBUTES = /gecko\)|chrome\/|libvlc|group-title|user-agent|safari\//i;

/** Tras la última coma, solo si hay basura: hay nombres con coma legítima. */
function rescueSpilledName(rawName: string): string {
  if (!SPILLED_ATTRIBUTES.test(rawName)) return rawName;
  const afterLastComma = rawName.slice(rawName.lastIndexOf(",") + 1).trim();
  return afterLastComma || rawName;
}

/** `BBC Persian (720p) (HEVC) [Not 24/7]` → `BBC Persian`; en bucle porque vienen apilados. */
export function cleanChannelName(rawName: string): string {
  let result = rescueSpilledName(rawName).trim();
  let previous: string;
  do {
    previous = result;
    result = result
      .replace(/\s*\[[^\]]*\]\s*$/, "")
      .replace(new RegExp(`[\\s([-]*\\b${QUALITY_TAG.source}\\b[\\s)\\]-]*$`, "i"), "")
      .replace(/[\s([-]*\d{3,4}p[\s)\]-]*$/i, "")
      .trim();
  } while (result !== previous && result.length > 0);
  return result || rawName.trim();
}

/** `Canal3.gt@SD` → `gt`: mucho más fiable que adivinar por el nombre. */
function countryFromTvgId(tvgId: string): string {
  const match = tvgId.match(/\.([a-z]{2})(?:@|$)/i);
  return match ? match[1].toLowerCase() : "";
}

function getDeduplicationKey(item: RawM3uChannel): string {
  const streamUrl = item.url?.trim();
  if (streamUrl) return `url:${streamUrl}`;
  const tvgId = item.tvg?.id?.trim();
  if (tvgId) return `tvg:${normalizeText(tvgId)}`;
  return `name:${normalizeText(item.name || item.title || "")}`;
}

// Un `Collator` reutilizado: `localeCompare` lo rehace en cada comparación (~1300 ms → ~50 ms).
const nameCollator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

function sortChannels(channels: ParsedChannel[]): ParsedChannel[] {
  // El rango una vez por canal, no dentro del comparador.
  const rank = new Map(channels.map((channel) => [channel, priorityRank(channel.name, channel.category)]));

  return [...channels].sort((a, b) => {
    const byCategory = compareByCategory(a.category, b.category);
    if (byCategory !== 0) return byCategory;

    // Dentro de la categoría mandan los importantes; el número de la lista no dice nada.
    const byPriority = (rank.get(a) ?? 0) - (rank.get(b) ?? 0);
    if (byPriority !== 0) return byPriority;

    return nameCollator.compare(a.name, b.name);
  });
}

export function parseM3uChannels(m3uText: string): ParsedChannel[] {
  let parsed: unknown;
  try {
    parsed = getParser()(m3uText);
  } catch (error) {
    console.error("❌ Error interpretando la lista M3U:", error);
    return [];
  }

  const rawChannels =
    (parsed as { channels?: RawM3uChannel[] })?.channels ||
    (parsed as { items?: RawM3uChannel[] })?.items ||
    [];
  if (!Array.isArray(rawChannels)) return [];

  const unique = new Map<string, RawM3uChannel>();
  for (const item of rawChannels) {
    if (!item?.url || !ESQUEMA_REPRODUCIBLE.test(item.url.trim())) continue;
    if (ADULT_CONTENT.test(`${item.name || item.title || ""} ${getGroupTitle(item)}`)) continue;
    const key = getDeduplicationKey(item);
    if (!unique.has(key)) unique.set(key, item);
  }

  /** La misma señal con otra URL va como `streamUrlBackup`: duplicarla partía la memoria de caídos. */
  const porNombre = new Map<string, ParsedChannel>();
  const enOrden: ParsedChannel[] = [];
  const claveNombre = (nombre: string, categoria: string) =>
    `${categoria}::${normalizeText(nombre)}`;

  for (const [index, item] of Array.from(unique.values()).entries()) {
    const name = cleanChannelName(item.name || item.title || item.tvg?.name || `Canal ${index + 1}`);
    const group = getGroupTitle(item);
    const tvgId = item.tvg?.id?.trim() ?? "";
    // El logo de la lista manda si tiene esquema válido (acaba en un `<img>`); si no, el índice local.
    const deLaLista = item.tvg?.logo || item.logo || "";
    const logoUrl =
      (ESQUEMA_REPRODUCIBLE.test(deLaLista.trim()) ? deLaLista : "") || findLogoUrl(name) || "";
    const category = classifyChannel({
      name,
      group,
      country: item.tvg?.country || countryFromTvgId(tvgId),
      language: item.tvg?.language ?? "",
    });
    const streamUrl = (item.url ?? "").trim();
    if (!streamUrl) continue;

    const clave = claveNombre(name, category);
    const existente = porNombre.get(clave);
    if (!existente) {
      // Tema y país del primero de cada fusión: la clave de fusión no cambia.
      const tema = temaDeCanal({ nombre: name, grupo: group });
      const pais = paisDeCanal({ nombre: name, tvgCountry: item.tvg?.country ?? "", tvgId });
      const canal: ParsedChannel = { name, category, logoUrl, streamUrl, tvgId, tema, pais };
      porNombre.set(clave, canal);
      enOrden.push(canal);
      continue;
    }
    // Misma señal, otra URL: respaldo si no hay ya uno y no es la misma.
    if (!existente.streamUrlBackup && existente.streamUrl !== streamUrl) {
      existente.streamUrlBackup = streamUrl;
      if (!existente.logoUrl && logoUrl) existente.logoUrl = logoUrl;
    }
  }

  // La fuente oficial pisa a la de la lista, y su respaldo al de la fusión:
  // las URLs viejas de esos canales dan 403 fuera de Guatemala.
  for (const canal of enOrden) {
    const oficial = fuenteOficial(canal.tvgId);
    if (!oficial) continue;
    canal.streamUrl = oficial.principal;
    canal.streamUrlBackup = oficial.respaldo;
  }

  return sortChannels(enOrden);
}

/**
 * Caché en memoria por tiempo, no por contenido (comparar exigía descargarla). Reloj monótono:
 * Next marca `Date.now()` como inestable al prerenderizar.
 */
let cachedPlaylist: { source: string; playlist: M3uPlaylist; expiresAt: number } | null = null;

export async function loadM3uPlaylist(): Promise<M3uPlaylist> {
  const source = getM3uSourceUrl();
  const fresh = cachedPlaylist?.source === source && cachedPlaylist.expiresAt > performance.now();
  if (fresh && cachedPlaylist) return cachedPlaylist.playlist;

  const m3uText = await fetchM3uText();

  // Un HTTP 200 puede traer solo la cabecera o señales que el navegador no reproduce.
  const channels = m3uText ? parseM3uChannels(m3uText) : [];
  if (!m3uText || channels.length === 0) {
    // Antes que dejar la guía vacía, se sirve la última lista buena aunque
    // haya caducado: que GitHub tenga un mal momento no debe apagar la TV.
    if (cachedPlaylist?.source === source) {
      console.warn("⚠️ Fallo al refrescar la lista M3U; se sirve la última copia buena.");
      return cachedPlaylist.playlist;
    }
    return { channels: [], epgUrl: null };
  }

  const playlist: M3uPlaylist = {
    channels,
    epgUrl: extractEpgUrl(m3uText),
  };
  cachedPlaylist = { source, playlist, expiresAt: performance.now() + PLAYLIST_CACHE_MS };
  return playlist;
}
