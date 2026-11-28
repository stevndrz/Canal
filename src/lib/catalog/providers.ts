import type { MediaType } from "./types";
import { publicConfig } from "@/lib/config";

/**
 * Proveedores por iframe: varios porque fallan de forma desigual. Los dominios rotan
 * sin aviso; si fallan con DNS, `curl -I` y actualizar. Marcadores: {tmdbId} {season} {episode}
 */

export interface EmbedProvider {
  /** Identificador estable; es lo que se guarda como preferencia. */
  id: string;
  /** Lo pone `getProviders()` de corrido: una numeración fija dejaría huecos al descartar. */
  label: string;
  /** Vacío en los proveedores que no cubren ese tipo (p.ej. solo películas). */
  movie: string;
  tv: string;
  /** Subtítulos en español comprobados: se promete en el botón. Hoy ninguno (VidSrc murió). */
  spanishSubtitles: boolean;
  /** Doblaje latino, se enseña en el botón. */
  latino?: boolean;
  /**
   * Puerta antirrobot: en la tele no se pasa nunca y se recarga en bucle. No se puede detectar
   * (vive en un iframe anidado), así que en televisor van últimos.
   */
  puertaAntirrobot?: boolean;
  /** Dice con su estado HTTP si no tiene el título (Vimeus: 404). Solo se marca lo verificado. */
  compruebaPorEstado?: boolean;
}

/**
 * Vimeus con cuenta propia en `vimeus.net` (el `.com` murió). Su 404 es exacto por episodio;
 * como no se sabe si una serie es anime, se ofrecen las dos rutas y la comprobación descarta.
 */
const VIMEUS = "https://vimeus.net/e";
const vista = () => `view_key=${encodeURIComponent(publicConfig.vimeusViewKey)}`;

/**
 * Vimeus trae popunder y preroll. El proxy que los quitaba rompía JWPlayer y se retiró;
 * el dueño acepta los anuncios a cambio de que funcione.
 */

/**
 * El orden es el producto (revisado con el dueño): Vimeus por el latino, Vidzee de recaída,
 * Multiembed tras Cloudflare y Vidrock. Para volver a probar uno, mirar si llega un `.m3u8`.
 */
const EMBED_PROVIDERS: Omit<EmbedProvider, "label">[] = [
  {
    // El del doblaje latino. `vimeos.net` es otro sitio: hash opaco por título, sin plantilla.
    id: "vimeus",
    get movie() {
      return `${VIMEUS}/movie?tmdb={tmdbId}&${vista()}&autoplay=1`;
    },
    get tv() {
      return `${VIMEUS}/serie?tmdb={tmdbId}&se={season}&ep={episode}&${vista()}&autoplay=1`;
    },
    spanishSubtitles: false,
    latino: true,
    // Responde 404 cuando no tiene el título (o ese episodio).
    compruebaPorEstado: true,
  },
  {
    // Vimeus para anime; la comprobación deja solo una de las dos rutas.
    id: "vimeus-anime",
    movie: "",
    get tv() {
      return `${VIMEUS}/anime?tmdb={tmdbId}&se={season}&ep={episode}&${vista()}&autoplay=1`;
    },
    spanishSubtitles: false,
    latino: true,
    compruebaPorEstado: true,
  },
  {
    // La recaída, y primero cuando Vimeus no lo tiene. `frame-ancestors *` gana a `X-Frame-Options`.
    // Responde 200 siempre: no se puede preguntar si tiene el título.
    id: "vidzee",
    movie: "https://player.vidzee.wtf/embed/movie/{tmdbId}",
    tv: "https://player.vidzee.wtf/embed/tv/{tmdbId}/{season}/{episode}",
    spanishSubtitles: false,
  },
  {
    // Tras un reto de Cloudflare que en teléfono y PC se pasa solo.
    id: "multiembed",
    movie: "https://multiembed.mov/?video_id={tmdbId}&tmdb=1",
    tv: "https://multiembed.mov/?video_id={tmdbId}&tmdb=1&season={season}&episode={episode}",
    spanishSubtitles: false,
    puertaAntirrobot: true,
  },
  {
    // Nuevo (2026-10-08). Subtítulos solo en inglés en su caché.
    id: "vidrock",
    movie: "https://vidrock.net/movie/{tmdbId}",
    tv: "https://vidrock.net/tv/{tmdbId}/{season}/{episode}",
    spanishSubtitles: false,
  },
];

/** Proveedor propio por entorno: apuntar a otro servidor sin recompilar. */
function providerFromEnv(): Omit<EmbedProvider, "label"> | null {
  const movie = publicConfig.embedPropioPelicula;
  const tv = publicConfig.embedPropioSerie;
  if (!movie && !tv) return null;
  return {
    id: "propio",
    movie: movie || tv || "",
    tv: tv || movie || "",
    spanishSubtitles: /(?:ds_lang|sub|sub_lang|lang)=es/i.test(`${movie} ${tv}`),
  };
}

/** Dominio de una plantilla, para detectar proveedores repetidos. */
function hostOf(template: string): string {
  try {
    return new URL(template).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

/** El propio delante, y fuera el de la lista que apunte a su mismo dominio (dos botones iguales). */
export function getProviders(): EmbedProvider[] {
  const propio = providerFromEnv();
  const lista = propio
    ? [
        propio,
        // Fuera el de la lista fija que apunte al mismo sitio que el propio.
        ...EMBED_PROVIDERS.filter(
          (provider) => hostOf(provider.movie) !== (hostOf(propio.movie) || hostOf(propio.tv))
        ),
      ]
    : EMBED_PROVIDERS;

  let numero = 0;
  return lista.map((provider) => ({
    ...provider,
    label: provider.id === "propio" ? "Mi servidor" : `Servidor ${++numero}`,
  }));
}

/** Solo en la tele: los de puerta antirrobot al final. Se ordenan, no se quitan. */
export function ordenarParaTelevisor<T extends { puertaAntirrobot?: boolean }>(
  proveedores: T[],
): T[] {
  return [
    ...proveedores.filter((proveedor) => !proveedor.puertaAntirrobot),
    ...proveedores.filter((proveedor) => proveedor.puertaAntirrobot),
  ];
}

export interface EmbedTarget {
  tmdbId: number;
  season?: number;
  episode?: number;
}

/** URL del iframe para un proveedor concreto, o null si no se puede armar. */
export function buildEmbedUrl(
  provider: EmbedProvider,
  mediaType: MediaType,
  target: EmbedTarget
): string | null {
  const pattern = (mediaType === "movie" ? provider.movie : provider.tv).trim();
  if (!pattern || !target.tmdbId) return null;

  const url = pattern
    .replaceAll("{tmdbId}", String(target.tmdbId))
    .replaceAll("{season}", String(target.season ?? 1))
    .replaceAll("{episode}", String(target.episode ?? 1));

  // Solo http(s): evita que una plantilla mal escrita acabe en javascript:
  return /^https?:\/\//i.test(url) ? url : null;
}

/** Siempre la URL real (el proxy de Vimeus está retirado); `null` si no se puede armar. */
export function buildIframeUrl(
  provider: EmbedProvider,
  mediaType: MediaType,
  target: EmbedTarget
): string | null {
  return buildEmbedUrl(provider, mediaType, target);
}

/**
 * Embeds de un título en un solo sitio, para que la ficha y `/api/stream` coincidan.
 * Sin numerar: se numera tras descartar, o quedarían huecos.
 */
export function servidoresEmbed(
  mediaType: MediaType,
  target: EmbedTarget,
  enTelevisor: boolean,
): ServidorEmbed[] {
  const lista = enTelevisor ? ordenarParaTelevisor(getProviders()) : getProviders();
  return lista.flatMap((provider) => {
    const url = buildEmbedUrl(provider, mediaType, target);
    const urlEmbed = buildIframeUrl(provider, mediaType, target);
    return url
      ? [{
          id: provider.id,
          label: provider.label,
          url,
          urlEmbed: urlEmbed ?? url,
          puertaAntirrobot: provider.puertaAntirrobot,
          subtitulos: provider.spanishSubtitles,
          latino: provider.latino,
          compruebaPorEstado: provider.compruebaPorEstado,
        }]
      : [];
  });
}

/** Lo que `servidoresEmbed` devuelve, con la etiqueta aún provisional. */
export interface ServidorEmbed {
  id: string;
  label: string;
  url: string;
  /** Lo que va al `src` del iframe; hoy igual a `url`. `disponibilidad.ts` usa `url`, la real. */
  urlEmbed?: string;
  puertaAntirrobot?: boolean;
  subtitulos?: boolean;
  latino?: boolean;
  compruebaPorEstado?: boolean;
}

/** Numerados tras los descartes; el propio conserva su nombre para no esconderlo. */
export function numerarServidores<T extends { id: string; label: string }>(servidores: T[]): T[] {
  let numero = 0;
  return servidores.map((servidor) =>
    servidor.id === "propio" ? servidor : { ...servidor, label: `Servidor ${++numero}` },
  );
}
