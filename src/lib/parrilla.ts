/** Cuentas de la parrilla sin DOM. En porcentajes, no píxeles: sirve igual en teléfono y tele. */

/** Un programa ya colocado en la franja. */
export interface BloqueParrilla {
  titulo: string;
  /** Inicio real, para la hora que se enseña. Puede ser anterior a la franja. */
  inicio: number;
  fin: number;
  /** Desde la izquierda de la franja, en porcentaje. */
  izquierda: number;
  /** Ancho dentro de la franja, en porcentaje. */
  ancho: number;
  /** Venía de antes de la franja: se dibuja cortado por la izquierda. */
  cortadoAlInicio: boolean;
  /** Sigue después de la franja. */
  cortadoAlFinal: boolean;
  /** No es un programa, es una franja sin datos en la guía. */
  hueco?: true;
}

/** Lo mínimo de un programa para colocarlo. */
export interface ProgramaCrudo {
  titulo: string;
  inicio: number;
  fin: number;
}

/** Cuánto abarca la parrilla de una vez. Tres horas caben y se leen. */
export const HORAS_VISIBLES = 3;

/** El ancho de una columna de la cabecera: media hora. */
export const PASO_MINUTOS = 30;

/** Sin esto, los dos segundos entre programas dejan rendijas de un píxel. */
export const HUECO_MINIMO_MS = 60_000;

/** El mismo margen que `/api/guia`, para no pedir franjas que el servidor rechace. */
export const MARGEN_FRANJA_MS = 7 * 24 * 60 * 60 * 1000;

/** En la media hora en punto: «20:07» no se lee y una franja que se mueve sola baila bajo el foco. */
export function inicioDeFranja(ahora: number, pasoMinutos = PASO_MINUTOS): number {
  const paso = pasoMinutos * 60_000;
  return Math.floor(ahora / paso) * paso;
}

/** Las marcas de la cabecera: una por cada paso de la franja. */
export function columnasDeFranja(
  desde: number,
  horas = HORAS_VISIBLES,
  pasoMinutos = PASO_MINUTOS,
): number[] {
  const cuantas = Math.round((horas * 60) / pasoMinutos);
  return Array.from({ length: cuantas }, (_, i) => desde + i * pasoMinutos * 60_000);
}

/** Dónde cae un instante dentro de la franja, de 0 a 100. */
export function posicionEnFranja(instante: number, desde: number, hasta: number): number {
  if (hasta <= desde) return 0;
  return Math.min(100, Math.max(0, ((instante - desde) / (hasta - desde)) * 100));
}

/** Los bloques suman el 100 %: permite pintar con `flex` en vez de elementos absolutos. */
export function filaDeParrilla(
  programas: readonly ProgramaCrudo[],
  desde: number,
  hasta: number,
): BloqueParrilla[] {
  if (hasta <= desde) return [];

  const dentro = programas
    .filter((p) => p.fin > desde && p.inicio < hasta && p.fin > p.inicio)
    .sort((a, b) => a.inicio - b.inicio);

  const bloques: BloqueParrilla[] = [];
  let cursor = desde;

  const hueco = (inicio: number, fin: number) => {
    if (fin - inicio < HUECO_MINIMO_MS) return;
    bloques.push({
      titulo: "",
      inicio,
      fin,
      izquierda: posicionEnFranja(inicio, desde, hasta),
      ancho: posicionEnFranja(fin, desde, hasta) - posicionEnFranja(inicio, desde, hasta),
      cortadoAlInicio: false,
      cortadoAlFinal: false,
      hueco: true,
    });
  };

  for (const programa of dentro) {
    // Guías con programas solapados: se ignora lo que ya quedó cubierto en vez
    // de dibujar bloques encima. Pasa en las guías agregadas de varias fuentes.
    if (programa.fin <= cursor) continue;

    const inicioVisible = Math.max(programa.inicio, cursor);
    if (inicioVisible > cursor) hueco(cursor, inicioVisible);

    const finVisible = Math.min(programa.fin, hasta);
    const izquierda = posicionEnFranja(inicioVisible, desde, hasta);
    bloques.push({
      titulo: programa.titulo,
      inicio: programa.inicio,
      fin: programa.fin,
      izquierda,
      ancho: posicionEnFranja(finVisible, desde, hasta) - izquierda,
      cortadoAlInicio: programa.inicio < desde,
      cortadoAlFinal: programa.fin > hasta,
    });
    cursor = finVisible;
    if (cursor >= hasta) break;
  }

  if (cursor < hasta) hueco(cursor, hasta);
  return bloques;
}

/** Aparte del bloque: el bloque se calcula una vez y el «ahora» avanza. */
export function estaEnEmision(bloque: BloqueParrilla, ahora: number): boolean {
  return !bloque.hueco && bloque.inicio <= ahora && ahora < bloque.fin;
}

/** Dentro del margen de `/api/guia`; aquí se decide hasta dónde se puede navegar. */
export function moverFranja(desde: number, horas: number, ahora: number): number {
  const propuesta = desde + horas * 60 * 60 * 1000;
  const minimo = ahora - MARGEN_FRANJA_MS;
  const maximo = ahora + MARGEN_FRANJA_MS;
  return Math.min(maximo, Math.max(minimo, propuesta));
}
