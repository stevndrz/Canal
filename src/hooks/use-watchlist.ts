"use client";

import { useCallback, useEffect, useMemo } from "react";
import { alternarEn, guardarLocal, interpretarLista, leerLocal } from "@/lib/almacen-local";
import type { CardItem } from "@/lib/media-item";
import { interpretarMiLista, tarjetasAlDia } from "@/lib/mi-lista";
import { useAlmacenLocal } from "@/hooks/use-almacen-local";

const CLAVES = "canalcasa:watchlist";
/** Aparte de las claves: una pestaña con la versión anterior las sigue entendiendo igual. */
const TARJETAS = "canalcasa:watchlist-tarjetas";

function recordar(nuevas: readonly CardItem[]) {
  guardarLocal(TARJETAS, tarjetasAlDia(interpretarMiLista(leerLocal(CLAVES), leerLocal(TARJETAS)), nuevas));
}

/** «Mi lista» en este aparato, con claves de `claveCatalogo()`: el `tmdbId` solo se repite entre tipos. */
export function useWatchlist() {
  const claves = useAlmacenLocal(CLAVES);
  const tarjetas = useAlmacenLocal(TARJETAS);
  const ids = useMemo(() => interpretarMiLista(claves, tarjetas), [claves, tarjetas]);

  const toggle = useCallback((clave: string, tarjeta?: CardItem) => {
    guardarLocal(CLAVES, alternarEn(interpretarLista<string>(leerLocal(CLAVES)) ?? [], clave));
    recordar(tarjeta ? [tarjeta] : []);
  }, []);

  return { ids, toggle };
}

/** Lo que se guardó sin tarjeta (el «＋» de la portada, o antes de recordarlas): se apunta al verlo en una fila. */
export function useRecordarTarjetas(filas: readonly { tarjetas: CardItem[] }[]) {
  const { ids } = useWatchlist();
  useEffect(() => {
    const faltan = filas.flatMap((fila) => fila.tarjetas).filter((tarjeta) => ids.get(tarjeta.key) === null);
    if (faltan.length > 0) recordar(faltan);
  }, [filas, ids]);
}
