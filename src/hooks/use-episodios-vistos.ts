"use client";

import { usePersistedSet } from "./use-persisted-set";

const CLAVE = "canalcasa:episodios-vistos";

/**
 * Capítulos vistos en este aparato, con las claves de `claveDeEpisodio()`.
 * Aparte del progreso porque allí terminar algo lo borra.
 */
export function useEpisodiosVistos() {
  return usePersistedSet<string>(CLAVE);
}
