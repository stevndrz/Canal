/** Flechas dentro de un grupo de opciones, en lógica pura para probarla sin navegador. */

export type Orientacion = "horizontal" | "vertical" | "ambas";

/**
 * Índice al que lleva la tecla, o `null`. En el borde no da la vuelta: la flecha tiene
 * que salir hacia el control de al lado, o el foco quedaría atrapado.
 */
export function indiceSiguiente(
  actual: number,
  total: number,
  tecla: string,
  orientacion: Orientacion = "horizontal",
): number | null {
  if (total <= 0) return null;
  const horizontal = orientacion !== "vertical";
  const vertical = orientacion !== "horizontal";

  let paso = 0;
  if (horizontal && tecla === "ArrowRight") paso = 1;
  else if (horizontal && tecla === "ArrowLeft") paso = -1;
  else if (vertical && tecla === "ArrowDown") paso = 1;
  else if (vertical && tecla === "ArrowUp") paso = -1;
  else if (tecla === "Home") return actual === 0 ? null : 0;
  else if (tecla === "End") return actual === total - 1 ? null : total - 1;
  else return null;

  const destino = actual + paso;
  return destino < 0 || destino >= total ? null : destino;
}

/** La cifra se repite a propósito: «Borrar 120 favoritos» hace dudar a quien pensaba borrar dos. */
export function contarCosas(cantidad: number, singular: string, plural: string): string {
  // «es-GT», como el resto de cifras de la app: con «es» a secas los miles de
  // cuatro cifras no se separan, y Ajustes decía «4816» donde Canales «4,816».
  return `${cantidad.toLocaleString("es-GT")} ${cantidad === 1 ? singular : plural}`;
}
