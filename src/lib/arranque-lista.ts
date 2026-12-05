import type { ViewId } from "./types";

/**
 * Cuándo pedir `/api/canales`: después del arranque, que en una tele lenta son 0,75 s de JS
 * compitiendo con el vídeo. Ya (0) si falta el último canal o se está en Canales/Buscar.
 */
export const ESPERA_TELE_MS = 3000;
export const ESPERA_MS = 1200;

export function esperaParaLaLista({
  vista,
  ultimoFueraDelRecorte,
  esTV,
}: {
  vista: ViewId;
  ultimoFueraDelRecorte: boolean;
  esTV: boolean;
}): number {
  if (ultimoFueraDelRecorte || vista === "canales" || vista === "buscar") return 0;
  return esTV ? ESPERA_TELE_MS : ESPERA_MS;
}
