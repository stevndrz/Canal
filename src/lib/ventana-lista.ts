/**
 * Qué filas montar: montar las 7.822 eran 15.650 `[data-nav]` medidos en cada flecha.
 * `content-visibility` no sirve: es de Chromium 85 y las teles van de 53 a 79.
 */

/** Filas de más que se montan por arriba y por abajo de lo estrictamente visible. */
export const HOLGURA = 12;

export interface Ventana {
  /** Primer índice montado. */
  desde: number;
  /** Primer índice YA NO montado (exclusivo), al estilo de `slice`. */
  hasta: number;
  /** Alto en píxeles del hueco de arriba, para que la barra no salte. */
  huecoArriba: number;
  /** Alto en píxeles del hueco de abajo. */
  huecoAbajo: number;
}

export interface MedidasLista {
  /** Cuánto ha bajado la ventana. */
  desplazamiento: number;
  /** Alto visible de la ventana. */
  alto: number;
  /** Dónde empieza la lista respecto al principio del documento. */
  inicioLista: number;
  /** Alto de una fila, hueco incluido. */
  altoFila: number;
  /** Cuántas filas hay en total. */
  total: number;
  /** Filas de margen; se deja abierto para las pruebas. */
  holgura?: number;
}

/** Con holgura, el mando siempre tiene una fila montada a la que saltar. */
export function calcularVentana({
  desplazamiento,
  alto,
  inicioLista,
  altoFila,
  total,
  holgura = HOLGURA,
}: MedidasLista): Ventana {
  // Sin un alto de fila creíble (primer render) se monta todo.
  if (!Number.isFinite(altoFila) || altoFila <= 0 || total <= 0) {
    return { desde: 0, hasta: total, huecoArriba: 0, huecoAbajo: 0 };
  }

  // Cuánto de la lista queda por encima del borde superior de la ventana.
  const recorrido = Math.max(0, desplazamiento - inicioLista);
  const primeraVisible = Math.floor(recorrido / altoFila);
  const cuantasCaben = Math.ceil(alto / altoFila);

  const desde = Math.max(0, primeraVisible - holgura);
  const hasta = Math.min(total, primeraVisible + cuantasCaben + holgura);

  return {
    desde,
    hasta,
    // Los huecos sustituyen a las filas que no se montan, para que la barra de
    // desplazamiento mida lo mismo que si estuvieran todas y no dé tirones.
    huecoArriba: desde * altoFila,
    huecoAbajo: Math.max(0, (total - hasta) * altoFila),
  };
}

/** Solo si cambia de verdad: el scroll se dispara decenas de veces por segundo. */
export function ventanaCambio(anterior: Ventana, siguiente: Ventana): boolean {
  return anterior.desde !== siguiente.desde || anterior.hasta !== siguiente.hasta;
}
