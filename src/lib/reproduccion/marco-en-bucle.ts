/**
 * Detecta un embed que se recarga sin fin (la puerta de Turnstile en una tele). `sandbox` no lo
 * evita; lo único visible desde fuera es cuántas veces carga el marco.
 */

/** Tres: algunos navegan un par de veces legítimamente; a la cuarta es un bucle. */
export const CARGAS_ANTES_DE_RENDIRSE = 3;

/** Más que esto entre dos cargas ya es navegación normal, no un bucle. */
export const VENTANA_BUCLE_MS = 15_000;

/** Lo que se lleva contado de un marco concreto. */
export interface ConteoDeCargas {
  /** Servidor al que pertenece el conteo; cambiar de servidor lo reinicia. */
  servidorId: string;
  veces: number;
  /** Marca de la primera carga de la tanda. */
  desde: number;
}

export type VeredictoDeCarga =
  | { conteo: ConteoDeCargas; enBucle: false }
  | { conteo: ConteoDeCargas; enBucle: true };

/** Devuelve el conteo nuevo sin mutar, para poder probar la decisión entera. */
export function registrarCarga(
  previo: ConteoDeCargas | null,
  servidorId: string,
  ahora: number,
): VeredictoDeCarga {
  const esOtraTanda =
    previo === null ||
    previo.servidorId !== servidorId ||
    ahora - previo.desde > VENTANA_BUCLE_MS;

  if (esOtraTanda) {
    return { conteo: { servidorId, veces: 1, desde: ahora }, enBucle: false };
  }

  const conteo = { ...previo, veces: previo.veces + 1 };
  return { conteo, enBucle: conteo.veces > CARGAS_ANTES_DE_RENDIRSE };
}
