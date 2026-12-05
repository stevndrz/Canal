import { track } from "@vercel/analytics";

/**
 * Telemetría real por Vercel Analytics (ya está ahí): arranque, atasco y fallo. Los cambios
 * de calidad no, que en IPTV son constantes y ahogarían el panel.
 */

export type MotorMedido = "hls" | "mpegts" | "flv" | "native";
export type ContextoMedido = "canal" | "pelicula";

/** Ruido, no señal: un `waiting` de menos de esto es el hueco normal entre segmentos. */
const UMBRAL_ATASCO_MS = 300;

export function marcarInicio(): number {
  return performance.now();
}

export function registrarArranque(desde: number, motor: MotorMedido, contexto: ContextoMedido): void {
  track("reproduccion_arranque", { motor, contexto, ms: Math.round(performance.now() - desde) });
}

export function registrarAtasco(desde: number, motor: MotorMedido, contexto: ContextoMedido): void {
  const ms = Math.round(performance.now() - desde);
  if (ms < UMBRAL_ATASCO_MS) return;
  track("reproduccion_atasco", { motor, contexto, ms });
}

export function registrarFallo(motor: MotorMedido, contexto: ContextoMedido): void {
  track("reproduccion_fallo", { motor, contexto });
}

/**
 * Fallos de la sala contados por cada aparato: casi nada pasa por el servidor y los registros
 * duran una hora. Sin datos de nadie: ni código, ni alias, ni título.
 */
export type FalloDeSala = "no_arranco" | "sin_sonido" | "desincronia" | "corte" | "sin_conexion";

/** Un mismo fallo, como mucho una vez cada tanto: un wifi malo no debe mandar cien eventos. */
const ENTRE_IGUALES_MS = 30_000;
/** Y un tope por visita, por si algo entra en bucle. */
const MAX_POR_VISITA = 40;

/** Aparte de `registrarSala` para probarlo sin navegador ni reloj. */
export function crearFreno(entreIgualesMs = ENTRE_IGUALES_MS, maximo = MAX_POR_VISITA) {
  const ultimo = new Map<string, number>();
  let enviados = 0;
  return (clave: string, ahora: number): boolean => {
    if (enviados >= maximo) return false;
    const antes = ultimo.get(clave);
    if (antes !== undefined && ahora - antes < entreIgualesMs) return false;
    ultimo.set(clave, ahora);
    enviados += 1;
    return true;
  };
}

const frenoSala = crearFreno();

export function registrarSala(que: FalloDeSala, datos: Record<string, string | number> = {}): void {
  if (!frenoSala(que, Date.now())) return;
  try {
    track(`sala_${que}`, datos);
  } catch {
    // Medir nunca puede romper la película.
  }
}
