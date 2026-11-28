"use client";

import { usePersistedSet } from "./use-persisted-set";

const CLAVE = "canalcasa:watchlist";

/** «Mi lista» en este aparato, con claves de `claveCatalogo()`: el `tmdbId` solo se repite entre tipos. */
export function useWatchlist() {
  return usePersistedSet<string>(CLAVE);
}
