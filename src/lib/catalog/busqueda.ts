/** Sin resultados, TMDB caído y demasiado seguido piden cosas distintas a quien mira. */
export type EstadoBusqueda = "ok" | "no-disponible" | "limitado";

export interface RespuestaBusqueda<T> {
  estado: EstadoBusqueda;
  resultados: T[];
}

/** El 429 no trae `resultados`, así que el código va antes que el cuerpo; lo raro es «no disponible». */
export function leerRespuestaBusqueda<T>(status: number, cuerpo: unknown): RespuestaBusqueda<T> {
  if (status === 429) return { estado: "limitado", resultados: [] };

  const datos = (cuerpo ?? {}) as { resultados?: unknown; disponible?: unknown };
  const resultados = Array.isArray(datos.resultados) ? (datos.resultados as T[]) : null;

  if (resultados === null || datos.disponible === false || status >= 500) {
    return { estado: "no-disponible", resultados: [] };
  }
  return { estado: "ok", resultados };
}
