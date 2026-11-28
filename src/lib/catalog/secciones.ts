import type { MediaType } from "./types";

/**
 * Películas, Series y Anime por separado: se busca distinto. Las fichas siguen en
 * `/peliculas/[mediaType]/[id]` para no romper enlaces ni lo guardado.
 */
export type SeccionCatalogo = "peliculas" | "series" | "anime";

export interface DefinicionSeccion {
  id: SeccionCatalogo;
  ruta: string;
  titulo: string;
  /** `null` si deja elegir: en anime hay series y películas. */
  tipoFijo: MediaType | null;
}

export const SECCIONES: Record<SeccionCatalogo, DefinicionSeccion> = {
  peliculas: { id: "peliculas", ruta: "/peliculas", titulo: "Películas", tipoFijo: "movie" },
  series: { id: "series", ruta: "/series", titulo: "Series", tipoFijo: "tv" },
  anime: { id: "anime", ruta: "/anime", titulo: "Anime", tipoFijo: null },
};

/** TMDB no tiene «Anime»: Animación (16) con idioma original japonés. */
export const ANIMACION = 16;
export const IDIOMA_ANIME = "ja";

/** Dónde vive el catálogo de un tipo cuando no se está en Anime. */
export function rutaDeTipo(mediaType: MediaType): string {
  return mediaType === "tv" ? SECCIONES.series.ruta : SECCIONES.peliculas.ruta;
}

/** Las fichas cuelgan de `/peliculas/…`: sin esto, una serie encendía «Películas». */
export function seccionDeRuta(pathname: string): SeccionCatalogo | null {
  if (pathname.startsWith("/peliculas/tv/")) return "series";
  if (pathname.startsWith("/peliculas")) return "peliculas";
  if (pathname.startsWith("/series")) return "series";
  if (pathname.startsWith("/anime")) return "anime";
  return null;
}
