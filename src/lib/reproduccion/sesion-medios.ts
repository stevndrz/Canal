/** Lo que el sistema enseña fuera de la app (bloqueo, auriculares); lo conecta `use-sesion-de-medios.ts`. */

export interface MetadatosDeMedios {
  title: string;
  artist: string;
  artwork: { src: string; sizes?: string; type?: string }[];
}

/** El título y la carátula, en la forma de `MediaMetadata`. Sin carátula, sin `artwork`. */
export function metadatosDe(titulo: string, caratula?: string | null): MetadatosDeMedios {
  return {
    title: titulo.trim() || "CanalCasa",
    artist: "CanalCasa",
    // Solo http(s): acaba en manos del sistema, fuera de la página.
    artwork: caratula && /^https?:\/\//i.test(caratula) ? [{ src: caratula }] : [],
  };
}

/** `null` si aún no se puede: `setPositionState` lanza sin duración finita o con posición mayor. */
export function posicionDe(duracion: number, posicion: number, velocidad: number): { duration: number; position: number; playbackRate: number } | null {
  if (!Number.isFinite(duracion) || duracion <= 0 || !Number.isFinite(posicion)) return null;
  return { duration: duracion, position: Math.min(Math.max(0, posicion), duracion), playbackRate: velocidad > 0 ? velocidad : 1 };
}

/** A dónde lleva un salto desde los auriculares o la pantalla de bloqueo, sin salirse de la película. */
export function destinoDeSalto(actual: number, duracion: number, segundos: number): number {
  const tope = Number.isFinite(duracion) && duracion > 0 ? duracion : Infinity;
  return Math.min(Math.max(0, actual + segundos), tope);
}

/** Quieta más de esto se suelta: un teléfono olvidado en la sala no debe quedar encendido toda la noche. */
export const PANTALLA_ENCENDIDA_MS = 20 * 60_000;
