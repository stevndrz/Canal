/**
 * Cuándo sacar sola a la persona del reproductor de un proveedor en la tele, y si se tira el
 * servidor. Antes a los 20 s tiraba Vimeus con la película sonando.
 */

/** Con puerta antirrobot es un caso perdido: a los 8 s se saca y se tira el servidor. */
export const ESPERA_CON_PUERTA_MS = 8_000;

/** Sin puerta, donde Atrás no llega: el mando vuelve a los 20 s pero el servidor se queda (puede sonar). */
export const ESPERA_SIN_PUERTA_MS = 20_000;

export interface Rescate {
  esperaMs: number;
  /** Además de devolver el mando, pasar al siguiente servidor. */
  descartar: boolean;
}

export function rescateEnTele({
  conPuerta,
  atrasLlega,
}: {
  /** El servidor esconde su reproductor tras una comprobación antirrobot. */
  conPuerta: boolean;
  /** En la app de Android Atrás llega siempre (`MainActivity.alPulsarAtras`). */
  atrasLlega: boolean;
}): Rescate | null {
  if (conPuerta) return { esperaMs: ESPERA_CON_PUERTA_MS, descartar: true };
  // Con Atrás a mano nadie queda atrapado: no se rescata, se deja ver.
  if (atrasLlega) return null;
  return { esperaMs: ESPERA_SIN_PUERTA_MS, descartar: false };
}
