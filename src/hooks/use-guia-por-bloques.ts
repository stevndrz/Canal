"use client";

import { useEffect, useState } from "react";
import {
  GUIA_SIN_PEDIR,
  bloqueQueFalta,
  claveDe,
  juntarGuia,
  type ProgramaTupla,
} from "@/lib/guia-por-bloques";
import type { ProgramaCrudo } from "@/lib/parrilla";

/** Lo que se pide va un poco por detrás de lo que se ve: mantener una flecha no lanza una petición por paso. */
const ESPERA_MS = 180;
/** Tras un fallo. El cupo del servidor es por minuto: insistir antes lo alarga. */
const PAUSA_MS = 60_000;

/** Constante y no `[]` en línea: un literal nuevo por render anularía el `memo` de las filas. */
const SIN_PROGRAMAS: readonly ProgramaCrudo[] = [];

/** La programación de los canales entre `primero` y `ultimo`, de bloque en bloque. */
export function useGuiaPorBloques(
  canales: readonly { name: string }[],
  { primero, ultimo, desde, horas }: { primero: number; ultimo: number; desde: number; horas: number },
) {
  const [guia, setGuia] = useState(GUIA_SIN_PEDIR);
  const [fallo, setFallo] = useState(false);
  const [quieto, setQuieto] = useState({ primero, ultimo, desde, horas });

  useEffect(() => {
    const id = setTimeout(() => setQuieto({ primero, ultimo, desde, horas }), ESPERA_MS);
    return () => clearTimeout(id);
  }, [primero, ultimo, desde, horas]);

  const queda = (nombre: string) => !guia.recibidas.has(claveDe(nombre, quieto.desde, quieto.horas));
  // Como texto: moverse dentro del mismo bloque no corta la petición que ya va en camino.
  const pedido = fallo ? undefined : bloqueQueFalta(canales, quieto.primero, quieto.ultimo, queda)?.join("\n");

  useEffect(() => {
    if (pedido === undefined) return;
    const corte = new AbortController();
    (async () => {
      try {
        const parametros = new URLSearchParams({
          // Por salto de línea y no por coma: hay canales con coma en el nombre.
          canales: pedido,
          desde: String(quieto.desde),
          horas: String(quieto.horas),
        });
        const respuesta = await fetch(`/api/guia?${parametros}`, { signal: corte.signal });
        if (!respuesta.ok) throw new Error(String(respuesta.status));
        const datos = (await respuesta.json()) as { programas: ProgramaTupla[][] };
        setGuia((antes) => juntarGuia(antes, pedido.split("\n"), quieto.desde, quieto.horas, datos.programas));
      } catch {
        if (!corte.signal.aborted) setFallo(true);
      }
    })();
    return () => corte.abort();
  }, [pedido, quieto.desde, quieto.horas]);

  useEffect(() => {
    if (!fallo) return;
    const id = setTimeout(() => setFallo(false), PAUSA_MS);
    return () => clearTimeout(id);
  }, [fallo]);

  return {
    /** Lo que se sabe del canal, de esta franja o de otra. */
    programasDe: (nombre: string) => guia.programas.get(nombre) ?? SIN_PROGRAMAS,
    /** Lo de esta franja aún no ha llegado, y se espera. */
    esperando: (nombre: string) => !fallo && !guia.recibidas.has(claveDe(nombre, desde, horas)),
    /** La última petición falló: se vuelve a intentar sola pasado un minuto. */
    fallo,
    reintentar: () => setFallo(false),
  };
}
