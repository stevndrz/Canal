/**
 * Canales que dejaron de responder en este aparato, para apartarlos. Por hash de la URL
 * y no por `id`, que es la posición y cambia con la lista.
 */

/** Fallos seguidos antes de dar un canal por caído. */
export const FALLOS_PARA_APARTAR = 2;

/** Cuánto se recuerda un canal caído. */
export const OLVIDO_MS = 7 * 24 * 60 * 60 * 1000;

/** Tope de canales recordados. */
export const MAX_RECORDADOS = 400;

/** Lo que se sabe de un canal que ha fallado. */
export interface Caido {
  /** Fallos seguidos. Un éxito lo borra entero. */
  fallos: number;
  /** Cuándo fue el último fallo. */
  visto: number;
}

export type MemoriaCaidos = Record<string, Caido>;

/** FNV-1a en base 36: una colisión solo hereda mala fama unos días, no hace falta más. */
export function claveDeCanal(streamUrl: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < streamUrl.length; i += 1) {
    hash ^= streamUrl.charCodeAt(i);
    // El equivalente a multiplicar por 16777619 sin salirse de 32 bits.
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

/** Dos fallos seguidos y no uno: un corte puntual no hace cadáver a un canal. */
export function registrarFallo(memoria: MemoriaCaidos, clave: string, ahora: number): MemoriaCaidos {
  const previo = memoria[clave];
  const siguiente: MemoriaCaidos = {
    ...memoria,
    [clave]: { fallos: (previo?.fallos ?? 0) + 1, visto: ahora },
  };
  return podar(siguiente, ahora);
}

/** Se vio: se le borra el historial entero, no se le resta un fallo. */
export function registrarExito(memoria: MemoriaCaidos, clave: string): MemoriaCaidos {
  if (!(clave in memoria)) return memoria;
  const siguiente = { ...memoria };
  delete siguiente[clave];
  return siguiente;
}

/** ¿Está apartado ahora mismo? */
export function estaCaido(memoria: MemoriaCaidos, clave: string, ahora: number): boolean {
  const caido = memoria[clave];
  if (!caido) return false;
  if (ahora - caido.visto > OLVIDO_MS) return false;
  return caido.fallos >= FALLOS_PARA_APARTAR;
}

/** Caídos al final, sin perder ninguno (resucitan a menudo) y conservando el orden relativo. */
export function ordenarPorSalud<T extends { streamUrl: string }>(
  canales: T[],
  memoria: MemoriaCaidos,
  ahora: number,
): T[] {
  // Sin nada apuntado no se toca el array: es el caso normal y recorrerlo dos
  // veces para nada, con 7.822 elementos, se nota en un televisor.
  if (Object.keys(memoria).length === 0) return canales;

  const sanos: T[] = [];
  const caidos: T[] = [];
  for (const canal of canales) {
    (estaCaido(memoria, claveDeCanal(canal.streamUrl), ahora) ? caidos : sanos).push(canal);
  }
  return caidos.length === 0 ? canales : [...sanos, ...caidos];
}

/** Fuera lo caducado y, si aun así sobra, lo más viejo. */
function podar(memoria: MemoriaCaidos, ahora: number): MemoriaCaidos {
  const vivos = Object.entries(memoria).filter(([, caido]) => ahora - caido.visto <= OLVIDO_MS);
  if (vivos.length <= MAX_RECORDADOS) return Object.fromEntries(vivos);
  return Object.fromEntries(
    vivos.sort((a, b) => b[1].visto - a[1].visto).slice(0, MAX_RECORDADOS),
  );
}
