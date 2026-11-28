import type { MediaType } from "./types";

/**
 * Géneros de series que TMDB deja en inglés aunque se pida `es-MX` («Soap», «Kids»…).
 * Por id, que es estable; los comunes ya llegan bien.
 */
const GENEROS_SERIE: Record<number, string> = {
  10759: "Acción y aventura",
  10762: "Infantil",
  10763: "Noticias",
  10764: "Telerrealidad",
  10765: "Ciencia ficción y fantasía",
  10766: "Telenovela",
  10767: "Programas de entrevistas",
  10768: "Bélica y política",
};

/** Noticias y entrevistas encabezaban «Series populares» (se emiten a diario); fuera de las filas por defecto. */
export const GENEROS_FUERA_DE_FILAS_DE_SERIES = [10763, 10767] as const;

/** Terror: no se ofrece de entrada en la portada, donde puede haber niños. */
export const GENERO_TERROR = 27;

/** De la tabla si TMDB lo deja en inglés; si no, el suyo, para que un género nuevo no desaparezca. */
export function nombreDeGenero(mediaType: MediaType, id: number, nombreTmdb: string): string {
  if (mediaType === "tv") return GENEROS_SERIE[id] ?? nombreTmdb;
  return nombreTmdb;
}

/** Ver `nombreDeGenero`, aplicado a una lista entera. */
export function traducirGeneros<T extends { id: number; name: string }>(
  mediaType: MediaType,
  generos: readonly T[],
): T[] {
  return generos.map((genero) => ({ ...genero, name: nombreDeGenero(mediaType, genero.id, genero.name) }));
}
