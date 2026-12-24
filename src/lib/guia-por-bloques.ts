/** Lo que comparten las dos guías y `/api/guia`: qué se pide de una vez y cómo se junta. Sin DOM. */

import type { ProgramaCrudo } from "./parrilla";

/** Un programa tal como viaja, en tuplas: inicio, fin, título. */
export type ProgramaTupla = [number, number, string];

/** Tope de amplificación de la ruta: sin él, cualquiera hace recorrer la guía al servidor sin fin. */
export const CANALES_POR_BLOQUE = 40;

export interface GuiaPedida {
  /** Todo lo que se sabe de cada canal, de la franja que sea: quien pinta ya recorta. */
  programas: ReadonlyMap<string, readonly ProgramaCrudo[]>;
  /** Qué canales han contestado ya para cada franja. Ver `claveDe`. */
  recibidas: ReadonlySet<string>;
}

export const GUIA_SIN_PEDIR: GuiaPedida = { programas: new Map(), recibidas: new Set() };

export function claveDe(nombre: string, desde: number, horas: number): string {
  return `${desde}|${horas}|${nombre}`;
}

/**
 * El primer bloque que toca `[primero, ultimo]` y no está entero, o `null`. Los bloques son fijos:
 * moverse una fila no cambia lo que se pide, y la misma dirección se repite y se guarda en el borde.
 */
export function bloqueQueFalta(
  canales: readonly { name: string }[],
  primero: number,
  ultimo: number,
  falta: (nombre: string) => boolean,
): string[] | null {
  const inicio = Math.floor(Math.max(0, primero) / CANALES_POR_BLOQUE) * CANALES_POR_BLOQUE;
  for (let i = inicio; i <= ultimo && i < canales.length; i += CANALES_POR_BLOQUE) {
    const nombres = canales.slice(i, i + CANALES_POR_BLOQUE).map((canal) => canal.name);
    if (nombres.some(falta)) return nombres;
  }
  return null;
}

/** Suma una respuesta a lo que ya había, sin repetir el programa que cae entre dos franjas. */
export function juntarGuia(
  antes: GuiaPedida,
  nombres: readonly string[],
  desde: number,
  horas: number,
  respuesta: readonly (readonly ProgramaTupla[])[],
): GuiaPedida {
  const programas = new Map(antes.programas);
  const recibidas = new Set(antes.recibidas);
  nombres.forEach((nombre, i) => {
    recibidas.add(claveDe(nombre, desde, horas));
    const conocidos = programas.get(nombre) ?? [];
    const nuevos = (respuesta[i] ?? [])
      .filter(([inicio]) => !conocidos.some((programa) => programa.inicio === inicio))
      .map(([inicio, fin, titulo]) => ({ inicio, fin, titulo }));
    if (nuevos.length > 0) programas.set(nombre, [...conocidos, ...nuevos]);
  });
  return { programas, recibidas };
}
