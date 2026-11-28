/** Las dos cuentas de la guía en pantalla, en un solo sitio. */

/** 0-100, o `null` sin guía o con un tramo absurdo. El reloj por argumento: pura y sin romper `purity`. */
export function porcentajeDelPrograma(
  inicio: number | undefined,
  fin: number | undefined,
  ahora: number | undefined,
): number | null {
  if (!inicio || !fin || !ahora || fin <= inicio) return null;
  return Math.min(100, Math.max(0, ((ahora - inicio) / (fin - inicio)) * 100));
}

/** La hora de un instante, en el formato que se lee en Guatemala. */
export function hora(millis?: number): string {
  if (!millis) return "";
  return new Date(millis).toLocaleTimeString("es-GT", { hour: "numeric", minute: "2-digit" });
}

/** El actual o, si ya terminó (la página puede llevar horas abierta), el siguiente. `null` con `ahora` = 0. */
export function queDanAhora(
  canal: { currentProgram?: string; currentStart?: number; currentEnd?: number; nextProgram?: string; nextStart?: number },
  ahora: number,
): { titulo: string; hasta?: number } | null {
  if (!ahora) return null;
  const { currentProgram, currentStart, currentEnd, nextProgram, nextStart } = canal;
  if (currentProgram && currentEnd && currentEnd > ahora && (!currentStart || currentStart <= ahora)) {
    return { titulo: currentProgram, hasta: currentEnd };
  }
  // Dos horas como mucho: después ya puede ir por otro programa.
  const reciente = nextStart && nextStart <= ahora && ahora - nextStart < 2 * 60 * 60_000;
  if (nextProgram && reciente && (!currentEnd || currentEnd <= ahora)) {
    // Del siguiente no se sabe cuándo acaba, y no se inventa.
    return { titulo: nextProgram };
  }
  return null;
}
