/** Por dónde iba: solo donde el `<video>` es nuestro; en un iframe la posición no se puede leer. */

/** Lo que se recuerda de un título empezado. */
export interface Marca {
  /** Segundo por el que iba. */
  posicion: number;
  /** Duración total. Sin ella no hay porcentaje que pintar. */
  duracion: number;
  /** Cuándo se vio por última vez. Ordena la fila y guía la poda. */
  visto: number;
}

export type MemoriaProgreso = Record<string, Marca>;

/** El mismo umbral que `MediaCard`, o habría títulos sin barra que la fila sigue ofreciendo. */
export const TERMINADO_PCT = 94;

/** Abrir una ficha y ver treinta segundos de anuncios no es «lo dejé a medias». */
export const MINIMO_PCT = 1;

/** Debajo de esto el porcentaje no significa nada: un clip corto, o un
 * `duration` que el navegador aún no sabe. En segundos. */
export const MINIMA_DURACION_S = 120;

/** Tope de títulos recordados. */
export const MAX_RECORDADOS = 200;

/** Cuánto se recuerda algo que nadie ha vuelto a tocar. */
export const OLVIDO_MS = 90 * 24 * 60 * 60 * 1000;

/** Derivada de `CardItem.key` y no del `tmdbId`: reconstruirla separaba las claves. Un episodio va aparte. */
export function claveDeTitulo(
  claveBase: string,
  season?: number,
  episode?: number,
): string {
  if (season !== undefined && episode !== undefined) {
    return `${claveBase}-t${season}e${episode}`;
  }
  return claveBase;
}

/** La clave de una fuente propia. Su `id` ya es único dentro de la lista. */
export function claveDeFuente(id: string): string {
  return `fuente-${id}`;
}

/** Cuánto se lleva visto, de 0 a 100. */
export function porcentaje(marca: Marca): number {
  if (!(marca.duracion > 0)) return 0;
  const bruto = (marca.posicion / marca.duracion) * 100;
  // Acotado por si un `currentTime` se pasa de `duration` al terminar.
  return Math.min(100, Math.max(0, Math.round(bruto)));
}

/** Ni lo apenas empezado, ni lo acabado, ni lo que dura demasiado poco. */
export function valeLaPena(marca: Marca): boolean {
  if (marca.duracion < MINIMA_DURACION_S) return false;
  const pct = porcentaje(marca);
  return pct >= MINIMO_PCT && pct < TERMINADO_PCT;
}

/** Terminar borra la entrada en vez de guardar un 100: así la fila no acumula todo lo visto. */
export function marcar(
  memoria: MemoriaProgreso,
  clave: string,
  marca: Marca,
): MemoriaProgreso {
  if (!valeLaPena(marca)) {
    if (!(clave in memoria)) return memoria;
    const siguiente = { ...memoria };
    delete siguiente[clave];
    return siguiente;
  }
  return podar({ ...memoria, [clave]: marca }, marca.visto);
}

/** Olvida una entrada a mano: lo que se quita de la fila no vuelve. */
export function olvidar(memoria: MemoriaProgreso, clave: string): MemoriaProgreso {
  if (!(clave in memoria)) return memoria;
  const siguiente = { ...memoria };
  delete siguiente[clave];
  return siguiente;
}

/** `undefined` y no `0`: «desde el principio» no es «no hay nada guardado». */
export function posicionGuardada(
  memoria: MemoriaProgreso,
  clave: string,
): number | undefined {
  const marca = memoria[clave];
  if (!marca || !valeLaPena(marca)) return undefined;
  return marca.posicion;
}

/** Lo empezado, de lo más reciente a lo más viejo: el orden de la fila. */
export function enOrden(memoria: MemoriaProgreso): { clave: string; marca: Marca }[] {
  return Object.entries(memoria)
    .filter(([, marca]) => valeLaPena(marca))
    .sort((a, b) => b[1].visto - a[1].visto)
    .map(([clave, marca]) => ({ clave, marca }));
}

/** Primero lo caducado; si no cabe, lo más antiguo. */
export function podar(memoria: MemoriaProgreso, ahora: number): MemoriaProgreso {
  const vivas = Object.entries(memoria).filter(
    ([, marca]) => ahora - marca.visto <= OLVIDO_MS,
  );
  if (vivas.length <= MAX_RECORDADOS) {
    return vivas.length === Object.keys(memoria).length
      ? memoria
      : Object.fromEntries(vivas);
  }
  const recientes = vivas.sort((a, b) => b[1].visto - a[1].visto).slice(0, MAX_RECORDADOS);
  return Object.fromEntries(recientes);
}
