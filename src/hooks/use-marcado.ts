"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Channel } from "@/lib/types";
import {
  ESPERA_MS,
  canalDeMarcado,
  decidir,
  indexarParaMarcado,
  siguienteMarcado,
} from "@/lib/marcado";

/** Marcar un canal por número; las decisiones están en `lib/marcado.ts`. */
export function useMarcado(canales: Channel[], onCanal: (canal: Channel) => void) {
  const [marcado, setMarcado] = useState("");
  const [noExiste, setNoExiste] = useState(false);
  const temporizador = useRef<number | null>(null);

  // Se reconstruye solo cuando cambia la lista, no en cada tecla: con 7.822
  // canales son unas 31.000 entradas y hacerlo por pulsación se notaría.
  const indice = useMemo(() => indexarParaMarcado(canales), [canales]);

  const limpiar = useCallback(() => {
    if (temporizador.current !== null) window.clearTimeout(temporizador.current);
    temporizador.current = null;
  }, []);

  const saltar = useCallback(
    (numero: string) => {
      limpiar();
      const canal = canalDeMarcado(indice, numero);
      setMarcado("");
      setNoExiste(!canal);
      if (canal) onCanal(canal);
    },
    [indice, limpiar, onCanal],
  );

  const pulsarDigito = useCallback(
    (digito: string) => {
      setNoExiste(false);
      const siguiente = siguienteMarcado(marcado, digito);
      if (siguiente === null) return;

      const decision = decidir(indice, siguiente);
      if (decision.tipo === "saltar") {
        saltar(siguiente);
        return;
      }

      setMarcado(siguiente);
      limpiar();

      if (decision.tipo === "no-existe") {
        // Se dice ya y se borra, en vez de dos segundos de silencio con un número que no existe.
        setMarcado("");
        setNoExiste(true);
        return;
      }

      temporizador.current = window.setTimeout(() => saltar(siguiente), ESPERA_MS);
    },
    [marcado, indice, limpiar, saltar],
  );

  /**
   * OK termina el número sin esperar (si no, «103» esperaba por el 1030). En captura y
   * registrado una vez, para ir antes que `fullscreen-player.tsx`, que abriría la guía.
   */
  const pendiente = useRef({ marcado, saltar });
  useEffect(() => {
    pendiente.current = { marcado, saltar };
  }, [marcado, saltar]);
  useEffect(() => {
    const alPulsar = (evento: KeyboardEvent) => {
      if (evento.key !== "Enter" || !pendiente.current.marcado) return;
      evento.preventDefault();
      evento.stopPropagation();
      pendiente.current.saltar(pendiente.current.marcado);
    };
    window.addEventListener("keydown", alPulsar, true);
    return () => window.removeEventListener("keydown", alPulsar, true);
  }, []);

  // El indicador de «ese canal no existe» se va solo: es un aviso, no un estado.
  useEffect(() => {
    if (!noExiste) return undefined;
    const id = window.setTimeout(() => setNoExiste(false), ESPERA_MS);
    return () => window.clearTimeout(id);
  }, [noExiste]);

  useEffect(() => limpiar, [limpiar]);

  /** «7 · Canal 7»: se ve antes de saltar si se marcó bien. */
  const previsto = marcado ? canalDeMarcado(indice, marcado) : null;

  return { marcado, noExiste, previsto, pulsarDigito };
}
