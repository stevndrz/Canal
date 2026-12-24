"use client";

import { useCallback, useMemo } from "react";
import {
  alternarEn,
  guardarLocal,
  interpretarLista,
  interpretarObjeto,
  leerLocal,
} from "@/lib/almacen-local";
import { useAlmacenLocal } from "@/hooks/use-almacen-local";

/** Set en `localStorage` («Mi lista», episodios vistos); `string` para claves como `"movie-tmdb-550"`. */
export function usePersistedSet<T extends string | number = number>(key: string) {
  const crudo = useAlmacenLocal(key);
  const ids = useMemo(() => new Set<T>(interpretarLista<T>(crudo)), [crudo]);

  const toggle = useCallback(
    (id: T) => guardarLocal(key, alternarEn(interpretarLista<T>(leerLocal(key)) ?? [], id)),
    [key],
  );
  const clear = useCallback(() => guardarLocal(key, []), [key]);

  return { ids, toggle, clear };
}

/**
 * JSON guardado en el aparato, sobre un valor inicial. `inicial` no cuenta como dependencia:
 * hay quien lo pasa en línea, y el resultado sería otro objeto en cada render.
 */
export function usePersistedJson<T extends object>(key: string, inicial: T) {
  const crudo = useAlmacenLocal(key);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- ver arriba
  const valor = useMemo(() => interpretarObjeto(crudo, inicial), [crudo]);

  /** Parche o función, como `setState`: los caídos son lee-modifica-escribe y un parche usaría una copia vieja. */
  const guardar = useCallback(
    (parche: Partial<T> | ((actual: T) => Partial<T>)) => {
      const actual = interpretarObjeto(leerLocal(key), inicial);
      const cambios = typeof parche === "function" ? parche(actual) : parche;
      /** Sin cambios no se escribe: si no, cada llamada repintaba la app y tocaba el disco. */
      const igual = Object.keys(cambios).every(
        (clave) => actual[clave as keyof T] === cambios[clave as keyof T],
      );
      if (!igual) guardarLocal(key, { ...actual, ...cambios });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ver arriba
    [key],
  );

  return [valor, guardar] as const;
}
