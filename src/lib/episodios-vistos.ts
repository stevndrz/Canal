/**
 * Capítulos vistos, aparte de `progreso.ts` porque allí terminar borra. Se marcan solos con
 * reproductor propio o a mano (un iframe no avisa del final). Claves de `claveDeTitulo()`.
 */

import { claveDeTitulo } from "./progreso";

/** En inglés porque es la forma de `ResolvedEpisode`, que es lo que pasa la ficha. */
export interface Episodio {
  season: number;
  episode: number;
}

/** La clave de un episodio, a partir de la clave del título. */
export function claveDeEpisodio(claveBase: string, episodio: Episodio): string {
  return claveDeTitulo(claveBase, episodio.season, episodio.episode);
}

/** ¿Está visto? */
export function estaVisto(vistos: ReadonlySet<string>, claveBase: string, episodio: Episodio): boolean {
  return vistos.has(claveDeEpisodio(claveBase, episodio));
}

/** Cuántos de estos episodios están vistos. Alimenta el «3/10» de la cabecera. */
export function cuantosVistos(
  vistos: ReadonlySet<string>,
  claveBase: string,
  episodios: readonly Episodio[],
): number {
  return episodios.filter((episodio) => estaVisto(vistos, claveBase, episodio)).length;
}

/** El primero sin ver; si están todos vistos, el primero. `null` solo sin episodios. */
export function siguientePorVer<T extends Episodio>(
  vistos: ReadonlySet<string>,
  claveBase: string,
  episodios: readonly T[],
): T | null {
  if (episodios.length === 0) return null;
  return episodios.find((episodio) => !estaVisto(vistos, claveBase, episodio)) ?? episodios[0];
}

/** Las tres pestañas de la lista de episodios. */
export type FiltroEpisodios = "todos" | "porver" | "vistos";

/** Mismo orden en todas las pestañas: reordenar haría saltar el capítulo al marcarlo. */
export function filtrarEpisodios<T extends Episodio>(
  episodios: readonly T[],
  vistos: ReadonlySet<string>,
  claveBase: string,
  filtro: FiltroEpisodios,
): T[] {
  if (filtro === "todos") return [...episodios];
  const quiero = filtro === "vistos";
  return episodios.filter((episodio) => estaVisto(vistos, claveBase, episodio) === quiero);
}
