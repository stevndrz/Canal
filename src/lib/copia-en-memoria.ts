import { io } from "next/cache";
import { after } from "next/server";

/**
 * Lo que se descarga de fuera (la lista, las guías), guardado en memoria: se sirve al momento
 * aunque esté algo pasado y se renueva después de responder. Solo se espera a la red en frío.
 */
export interface TiemposDeCopia {
  /** Hasta aquí no se vuelve a pedir. */
  frescaMs: number;
  /** Hasta aquí se sirve mientras se renueva; si es más vieja, se espera a la nueva. */
  utilMs: number;
  /** Tras un fallo no se insiste antes de esto, o cada petición pagaría el tope de espera. Con 0, siempre. */
  reintentoMs: number;
}

/** `cargar` da `null` si falla; entonces sigue valiendo la última buena, tenga la edad que tenga. */
export function crearCopias<T>({ frescaMs, utilMs, reintentoMs }: TiemposDeCopia) {
  const copias = new Map<string, { valor: T; desde: number }>();
  const fallos = new Map<string, number>();
  const enCurso = new Map<string, Promise<T | null>>();

  /** Una descarga por clave aunque la pidan diez a la vez. */
  function renovar(clave: string, cargar: () => Promise<T | null>): Promise<T | null> {
    const pedida = enCurso.get(clave);
    if (pedida) return pedida;
    const nueva = cargar()
      .catch(() => null)
      .then((valor) => {
        enCurso.delete(clave);
        if (valor === null) {
          fallos.set(clave, Date.now());
        } else {
          fallos.delete(clave);
          copias.set(clave, { valor, desde: Date.now() });
        }
        return valor;
      });
    enCurso.set(clave, nueva);
    return nueva;
  }

  return async function obtener(clave: string, cargar: () => Promise<T | null>): Promise<T | null> {
    /**
     * Nada de esto en un prerender. Next hace uno en cada visita, corta a medias las descargas
     * que siguen abiertas y ese corte se guardaba como «no hay guía»: la portada salía sin ella.
     */
    await io();

    const ahora = Date.now();
    const copia = copias.get(clave);
    const edad = copia ? ahora - copia.desde : Infinity;
    if (copia && edad < frescaMs) return copia.valor;
    if (ahora - (fallos.get(clave) ?? -Infinity) < reintentoMs) return copia?.valor ?? null;

    if (copia && edad < utilMs) {
      despuesDeResponder(() => renovar(clave, cargar));
      return copia.valor;
    }
    return (await renovar(clave, cargar)) ?? copia?.valor ?? null;
  };
}

/** Con `after`: en Vercel la función se congela al responder y la descarga quedaría a medias. */
function despuesDeResponder(tarea: () => Promise<unknown>): void {
  try {
    after(tarea);
  } catch {
    // Fuera de una petición (las pruebas) no hay respuesta que esperar.
    void tarea();
  }
}
