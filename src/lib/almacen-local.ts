/**
 * Lo guardado en este aparato (`localStorage`), leído siempre de su sitio y avisando a quien lo mira.
 * Cada pantalla y cada pestaña tenía su copia y la escribía entera: con dos pestañas abiertas,
 * marcar un canal en la segunda borraba el favorito recién puesto en la primera.
 */
const EVENTO = "canalcasa:guardado";

/**
 * Con el almacenamiento cerrado o lleno (modo privado en webOS) la sesión sigue funcionando con
 * esto: lo que no se pudo guardar y lo que había en el disco en ese momento.
 */
const sinGuardar = new Map<string, { texto: string; habia: string | null }>();

function leerDelDisco(clave: string): string | null {
  try {
    return window.localStorage.getItem(clave);
  } catch {
    return null;
  }
}

/** Tal cual, sin interpretar: la instantánea de `useSyncExternalStore` tiene que ser estable. */
export function leerLocal(clave: string): string | null {
  const enDisco = leerDelDisco(clave);
  const pendiente = sinGuardar.get(clave);
  // Si el disco cambió, lo guardó otra pestaña: es más nuevo que lo que quedó aquí.
  return pendiente && pendiente.habia === enDisco ? pendiente.texto : enDisco;
}

export function guardarLocal(clave: string, valor: unknown): void {
  const texto = JSON.stringify(valor);
  try {
    window.localStorage.setItem(clave, texto);
    sinGuardar.delete(clave);
  } catch {
    sinGuardar.set(clave, { texto, habia: leerDelDisco(clave) });
  }
  window.dispatchEvent(new Event(EVENTO));
}

/** Avisa al cambiar aquí (evento propio) o en otra pestaña (`storage`, que no salta en la que escribe). */
export function suscribirLocal(avisar: () => void): () => void {
  window.addEventListener(EVENTO, avisar);
  window.addEventListener("storage", avisar);
  return () => {
    window.removeEventListener(EVENTO, avisar);
    window.removeEventListener("storage", avisar);
  };
}

/* ── Listas guardadas ───────────────────────────────────────────────────── */

/** Una lista guardada; `null` si no hay, o si es basura de otra versión. Los elementos no se revisan. */
export function interpretarLista<T>(crudo: string | null): T[] | null {
  if (!crudo) return null;
  try {
    const valor: unknown = JSON.parse(crudo);
    return Array.isArray(valor) ? (valor as T[]) : null;
  } catch {
    return null;
  }
}

/** Lo que hace un interruptor: si estaba, fuera; si no, al final. */
export function alternarEn<T>(lista: readonly T[], valor: T): T[] {
  return lista.includes(valor) ? lista.filter((otro) => otro !== valor) : [...lista, valor];
}

/** El recién usado, delante y sin repetir. La misma lista si ya estaba el primero. */
export function ponerDelante<T>(lista: T[], valor: T, limite: number): T[] {
  if (lista[0] === valor) return lista;
  return [valor, ...lista.filter((otro) => otro !== valor)].slice(0, limite);
}

/** Un objeto guardado sobre sus valores de serie: lo de una versión vieja no trae las claves nuevas. */
export function interpretarObjeto<T extends object>(crudo: string | null, inicial: T): T {
  if (!crudo) return inicial;
  try {
    const valor: unknown = JSON.parse(crudo);
    // Solo un objeto: un número o una cadena —basura de otra versión— se ignora.
    if (!valor || typeof valor !== "object" || Array.isArray(valor)) return inicial;
    return { ...inicial, ...(valor as Partial<T>) };
  } catch {
    return inicial;
  }
}
