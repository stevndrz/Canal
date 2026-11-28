/**
 * Qué se estaba viendo: lo que se abrió y el episodio, que se sabe aunque el vídeo sea un
 * iframe ajeno. Guarda título y carátula para pintar la fila sin pedir nada a TMDB.
 */

/** Un título empezado, con lo justo para volver a pintarlo y volver a abrirlo. */
export interface EnCurso {
  /** La clave de la tarjeta (`"tv-tmdb-125988"`). Ver `claveCatalogo`. */
  clave: string;
  mediaType: "movie" | "tv";
  /** El id tal cual va en la URL de la ficha (`"tmdb-125988"`). */
  id: string;
  titulo: string;
  poster: string | null;
  backdrop: string | null;
  /** Series: el episodio en el que se quedó. */
  temporada?: number;
  episodio?: number;
  tituloEpisodio?: string;
  /** Solo con reproductor propio; en un iframe no hay y la tarjeta no pinta barra. */
  porcentaje?: number;
  /** Cuándo fue la última vez. Ordena la fila y guía la poda. */
  visto: number;
}

export type MemoriaEnCurso = Record<string, EnCurso>;

/** Más bajo que en `progreso.ts`: cada entrada guarda título y carátulas, y es una fila, no un archivo. */
export const MAX_EN_CURSO = 24;

/** Cuánto se recuerda algo que nadie ha vuelto a abrir. */
export const OLVIDO_EN_CURSO_MS = 120 * 24 * 60 * 60 * 1000;

/** Una entrada por título, no por episodio: una tarjeta «T1 E4», no cuatro de la misma serie. */
export function anotar(memoria: MemoriaEnCurso, entrada: EnCurso): MemoriaEnCurso {
  const previa = memoria[entrada.clave];
  // Sin cambios, el mismo objeto: reabrir la ficha no reordena ni repinta.
  if (
    previa &&
    previa.temporada === entrada.temporada &&
    previa.episodio === entrada.episodio &&
    previa.porcentaje === entrada.porcentaje
  ) {
    return memoria;
  }
  return podarEnCurso({ ...memoria, [entrada.clave]: entrada }, entrada.visto);
}

/** Quitar algo de la fila a mano. Lo que se quita no vuelve. */
export function olvidarEnCurso(memoria: MemoriaEnCurso, clave: string): MemoriaEnCurso {
  if (!(clave in memoria)) return memoria;
  const siguiente = { ...memoria };
  delete siguiente[clave];
  return siguiente;
}

/** Lo empezado, de lo más reciente a lo más viejo: el orden de la fila. */
export function enCursoOrdenado(memoria: MemoriaEnCurso): EnCurso[] {
  return Object.values(memoria).sort((a, b) => b.visto - a.visto);
}

/** Primero lo caducado; si no cabe, lo más antiguo. */
export function podarEnCurso(memoria: MemoriaEnCurso, ahora: number): MemoriaEnCurso {
  const vivas = Object.entries(memoria).filter(
    ([, entrada]) => ahora - entrada.visto <= OLVIDO_EN_CURSO_MS,
  );
  if (vivas.length <= MAX_EN_CURSO) {
    return vivas.length === Object.keys(memoria).length ? memoria : Object.fromEntries(vivas);
  }
  const recientes = vivas.sort((a, b) => b[1].visto - a[1].visto).slice(0, MAX_EN_CURSO);
  return Object.fromEntries(recientes);
}

/** «T1 E4 · Título» o «Película»: es lo que distingue esta fila de una recomendación. */
export function resumen(entrada: EnCurso): string {
  if (entrada.mediaType !== "tv" || entrada.temporada === undefined) return "Película";
  const codigo = `T${entrada.temporada} E${entrada.episodio ?? 1}`;
  return entrada.tituloEpisodio ? `${codigo} · ${entrada.tituloEpisodio}` : codigo;
}
