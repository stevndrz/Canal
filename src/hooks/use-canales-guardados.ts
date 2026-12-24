"use client";

import { useCallback, useEffect, useMemo } from "react";
import type { Channel } from "@/lib/types";
import { claveDeId, idsDeClaves, idsEnOrden, leerGuardado, migrarIdsAClaves } from "@/lib/claves-canal";
import { alternarEn, guardarLocal, leerLocal, ponerDelante } from "@/lib/almacen-local";
import { useAlmacenLocal } from "@/hooks/use-almacen-local";

/**
 * Favoritos y recientes por clave estable, no por posición; hacia fuera siguen siendo ids.
 * Migra de las claves viejas cuando se puede sin perder nada, y no borra lo viejo.
 */

type Estado = { claves: string[] } | { ids: number[] };

interface Sitio {
  nueva: string;
  vieja: string;
}

const FAVORITOS: Sitio = { nueva: "canalcasa:favoritos", vieja: "canalcasa:favorites" };
const RECIENTES: Sitio = { nueva: "canalcasa:recientes", vieja: "canalcasa:recents" };

function interpretar(nueva: string | null, vieja: string | null): Estado {
  const nuevo = leerGuardado(nueva);
  if (nuevo && "claves" in nuevo) return nuevo;
  const viejo = leerGuardado(vieja);
  if (viejo && "ids" in viejo) return viejo;
  return { claves: [] };
}

/** Cambia lo que hay guardado ahora mismo, en el formato en que esté (aún sin migrar, en el viejo). */
function cambiar(
  sitio: Sitio,
  channels: readonly Channel[],
  id: number,
  hacer: <T extends string | number>(lista: T[], valor: T) => T[],
) {
  const actual = interpretar(leerLocal(sitio.nueva), leerLocal(sitio.vieja));
  if ("ids" in actual) {
    guardarLocal(sitio.vieja, hacer(actual.ids, id));
    return;
  }
  const clave = claveDeId(channels, id);
  if (clave === null) return;
  const siguiente = hacer(actual.claves, clave);
  if (siguiente !== actual.claves) guardarLocal(sitio.nueva, siguiente);
}

/** Lo guardado, migrado en cuanto se puede; compartido por favoritos y recientes. */
function useGuardado({ nueva, vieja }: Sitio, channels: readonly Channel[], listaCompleta: boolean): Estado {
  const crudoNuevo = useAlmacenLocal(nueva);
  const crudoViejo = useAlmacenLocal(vieja);
  const estado = useMemo(() => interpretar(crudoNuevo, crudoViejo), [crudoNuevo, crudoViejo]);

  useEffect(() => {
    if (!("ids" in estado)) return;
    const claves = migrarIdsAClaves(estado.ids, channels, listaCompleta);
    if (claves !== null) guardarLocal(nueva, claves);
  }, [estado, channels, listaCompleta, nueva]);

  return estado;
}

export function useFavoritosDeCanal(channels: readonly Channel[], listaCompleta: boolean) {
  const estado = useGuardado(FAVORITOS, channels, listaCompleta);
  const ids = useMemo(
    () => ("claves" in estado ? idsDeClaves(estado.claves, channels) : new Set(estado.ids)),
    [estado, channels],
  );

  const toggle = useCallback((id: number) => cambiar(FAVORITOS, channels, id, alternarEn), [channels]);

  /** Borrar es una decisión de la persona (Ajustes): vacía los dos formatos. */
  const clear = useCallback(() => {
    guardarLocal(FAVORITOS.nueva, []);
    guardarLocal(FAVORITOS.vieja, []);
  }, []);

  return useMemo(() => ({ ids, toggle, clear }), [ids, toggle, clear]);
}

/** Lista ordenada por uso reciente (los últimos vistos primero). */
export function useRecientesDeCanal(channels: readonly Channel[], listaCompleta: boolean, limite = 12) {
  const estado = useGuardado(RECIENTES, channels, listaCompleta);
  const ids = useMemo(
    () => ("claves" in estado ? idsEnOrden(estado.claves, channels) : estado.ids),
    [estado, channels],
  );

  const push = useCallback(
    (id: number) => cambiar(RECIENTES, channels, id, (lista, valor) => ponerDelante(lista, valor, limite)),
    [channels, limite],
  );

  /** Memoizado: una identidad nueva por render acababa repintando 121 tarjetas. */
  return useMemo(() => ({ ids, push }), [ids, push]);
}
