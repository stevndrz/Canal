/**
 * ¿El aviso del `<video>` es eco de lo que mandó la sala? Se compara con el estado esperado,
 * no por tiempo: en iPhone o la tele un salto tarda segundos y se reenviaba.
 */

export interface Esperado {
  tiempo: number;
  pausado: boolean;
  /** `Date.now()` del momento en que se aplicó. */
  desde: number;
}

/** Pasado esto, nada se toma por eco: el salto más lento medido no llega. */
export const ECO_MAXIMO_MS = 10_000;

export function esEco(
  esperado: Esperado | null,
  actual: { tiempo: number; pausado: boolean },
  ahora: number,
  tolerancia: number,
  evento: "play" | "pause" | "seeked",
): boolean {
  if (!esperado) return false;
  const pasado = ahora - esperado.desde;
  if (pasado < 0 || pasado > ECO_MAXIMO_MS) return false;
  if (actual.pausado !== esperado.pausado) return false;
  // Play o pausa como se pidió es la orden cumplida aunque el salto no haya terminado.
  if (evento !== "seeked") return true;
  // Si se pidió reproducir, el vídeo ha podido avanzar como mucho lo que ha
  // pasado desde entonces (menos, si tardó en arrancar).
  const avance = esperado.pausado ? 0 : pasado / 1000;
  return actual.tiempo >= esperado.tiempo - tolerancia && actual.tiempo <= esperado.tiempo + avance + tolerancia;
}

/**
 * Un pulso justo tras una acción local es viejo: se aplica tras `ESPERA_PULSO_MS` y se descarta
 * si este aparato mandó algo hace menos de `TRAS_ACCION_MS`. Solo los pulsos.
 */
export const ESPERA_PULSO_MS = 150;
export const TRAS_ACCION_MS = 1500;

export function pulsoVigente(ahora: number, ultimaAccionLocal: number): boolean {
  return ahora - ultimaAccionLocal >= TRAS_ACCION_MS;
}
