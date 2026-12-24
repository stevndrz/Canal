"use client";

import { useCallback, useRef } from "react";
import { cambioDeSalud, type LecturaDeSalud } from "@/lib/salud-de-la-emision";
import type { StreamPlayerState } from "@/components/stream-player";

/**
 * Lo que el reproductor aprende del canal: si dio imagen o falló. Lo usan los dos, la tarjeta de
 * Inicio y la pantalla completa: en la tele casi todo se ve en la segunda.
 *
 * Por flanco: por nivel, un canal caído escribía y reordenaba en cada vuelta.
 */
export function useSaludDelCanal(
  canalId: number,
  onSalud?: (canalId: number, funciona: boolean) => void,
): (lectura: StreamPlayerState) => void {
  const previo = useRef<{ canal: number; lectura: LecturaDeSalud } | null>(null);
  return useCallback(
    ({ streamError, isPlaying, ttffMs }: StreamPlayerState) => {
      // La `ref` guarda de qué canal es la lectura: compararla con otro canal inventaría un flanco.
      const anterior = previo.current?.canal === canalId ? previo.current.lectura : undefined;
      // «Funciona» es haber dado imagen: `isPlaying` sale `true` al zapear y un caído «revivía».
      const lectura = { streamError, isPlaying: isPlaying && ttffMs !== undefined };
      previo.current = { canal: canalId, lectura };
      const cambio = cambioDeSalud(anterior, lectura);
      if (cambio) onSalud?.(canalId, cambio === "revivio");
    },
    [canalId, onSalud],
  );
}
