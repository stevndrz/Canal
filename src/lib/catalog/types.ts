/**
 * Catálogo de Películas y Series. `embed`: iframe de un proveedor, con sus controles.
 * `manual`: enlace propio, con nuestro reproductor.
 */

export type MediaType = "movie" | "tv";

/** Reproducción delegada a un proveedor externo por iframe. */
export interface EmbedSource {
  kind: "embed";
  /** Clave del proveedor; si se omite se usa el configurado por defecto. */
  provider?: string;
}

export interface SubtitleTrack {
  label: string;
  /** Código de idioma BCP 47, ej. "es", "es-419", "en". */
  srclang: string;
  /** URL de un archivo .vtt (el formato que entiende <track> de forma nativa). */
  url: string;
  default?: boolean;
}

/** Una versión concreta reproducible: un idioma, una calidad, una URL. */
export interface ManualStream {
  /** Lo que ve el usuario en el selector, ej. "Latino 1080p". */
  label: string;
  url: string;
  /** `auto` deduce el motor por la extensión de la URL. */
  type?: "hls" | "mp4" | "auto";
  subtitles?: SubtitleTrack[];
}

export interface ManualSource {
  kind: "manual";
  streams: ManualStream[];
}

export type PlaybackSource = EmbedSource | ManualSource;

/** Excepción para un episodio suelto (otro doblaje, otro enlace). */
export interface CatalogEpisode {
  season: number;
  episode: number;
  /** Sobrescribe el título que devuelve TMDB. */
  title?: string;
  overview?: string;
  /** Si se omite, el episodio hereda la fuente de la serie. */
  source?: PlaybackSource;
}

export interface CatalogItem {
  /** Identificador interno estable; es lo que va en la URL. */
  id: string;
  mediaType: MediaType;
  /** Sin `tmdbId` hay que rellenar título y póster a mano. */
  tmdbId?: number;
  /** Estos tres sobrescriben lo que devuelve TMDB. */
  title?: string;
  poster?: string;
  overview?: string;
  /** Agrupación libre para las filas del catálogo, ej. "Para la familia". */
  collection?: string;
  source: PlaybackSource;
  episodes?: CatalogEpisode[];
}

/** Ya resuelta: `null` es «se buscó y no hay», distinto de `undefined`. */
export interface ResolvedCatalogItem extends Omit<CatalogItem, "title" | "poster" | "overview"> {
  title: string;
  poster: string | null;
  overview: string;
  backdrop: string | null;
  year: string | null;
  rating: number | null;
  /** Números de temporada disponibles (vacío en películas). */
  seasons: number[];
  /** La única señal fiable del audio: ningún proveedor publica sus pistas. */
  originalLanguage: string | null;
  /** Frase de cartel; vacía en la mayoría de títulos. */
  tagline: string;
  /** Minutos: la película entera, o el episodio típico de una serie. */
  duracion: number | null;
  generos: string[];
  reparto: { nombre: string; personaje: string; foto: string | null }[];
  /** Dirección en películas, creación en series. */
  autoria: string[];
  /** Solo con `fetchTitle` (la ficha); en las filas costaría una petición por título y es `null`. */
  imdbId: string | null;
  /** Como `imdbId`, solo en la ficha; el héroe lo pide aparte con `fetchTrailer`. */
  trailerUrl: string | null;
  /** Solo en títulos de listas; filtran sin pedir la ficha. */
  generoIds?: number[];
}

export interface ResolvedEpisode {
  season: number;
  episode: number;
  title: string;
  overview: string;
  still: string | null;
  source: PlaybackSource;
}

/** Una fila del catálogo; la comparten Inicio y `/peliculas`. */
export interface CatalogSection {
  title: string;
  items: ResolvedCatalogItem[];
  /** Enlace a la cuadrícula de la fila si es un filtro real; las colecciones a mano no lo traen. */
  href?: string;
}
