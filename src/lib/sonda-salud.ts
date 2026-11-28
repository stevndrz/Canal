/** La aritmética de `/api/salud`, sin red, para probarla. */

/** Lo que mide `/api/salud` de una URL. */
export interface LecturaSonda {
  ok: boolean;
  /** Tiempo hasta la primera respuesta, en ms. */
  ttffMs?: number;
  /** El cuerpo parecía una lista HLS (`#EXTM3U`). */
  esM3u8?: boolean;
}

/** 0-100; bajo 1 s se siente instantáneo y sobre 8 s la gente ya cambió de canal. */
export function puntuarSonda(lectura: LecturaSonda): number {
  if (!lectura.ok) return 0;
  const ttff = lectura.ttffMs ?? 8000;
  let puntos = 40;
  if (ttff < 1000) puntos += 40;
  else if (ttff < 3000) puntos += 30;
  else if (ttff < 8000) puntos += 15;
  if (lectura.esM3u8) puntos += 10;
  return Math.min(100, puntos);
}

export type EstadoSonda = "buena" | "regular" | "mala";

export function clasificarSonda(puntos: number): EstadoSonda {
  if (puntos >= 70) return "buena";
  if (puntos >= 40) return "regular";
  return "mala";
}
