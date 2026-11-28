/** Últimas búsquedas de este aparato, en `localStorage`: son de quien lo usa, no de la familia. */
export const CLAVE_BUSQUEDAS = "canalcasa:busquedas";

/** Cuántas se recuerdan: las que caben en dos líneas de fichas. */
export const MAX_BUSQUEDAS = 6;

/** La nueva delante; sin repetidas (sin mirar mayúsculas) ni vacías. */
export function agregarBusqueda(lista: string[], busqueda: string): string[] {
  const limpia = busqueda.trim().replace(/\s+/g, " ");
  if (limpia.length < 2) return lista;
  const clave = limpia.toLocaleLowerCase("es");
  const resto = lista.filter((item) => item.toLocaleLowerCase("es") !== clave);
  return [limpia, ...resto].slice(0, MAX_BUSQUEDAS);
}

export function quitarBusqueda(lista: string[], busqueda: string): string[] {
  return lista.filter((item) => item !== busqueda);
}

/** Lo guardado, tolerando basura: cualquier cosa que no sea texto se ignora. */
export function interpretarBusquedas(crudo: string | null): string[] {
  if (!crudo) return [];
  try {
    const valor: unknown = JSON.parse(crudo);
    return Array.isArray(valor)
      ? valor.filter((item): item is string => typeof item === "string").slice(0, MAX_BUSQUEDAS)
      : [];
  } catch {
    return [];
  }
}

const EVENTO = "canalcasa:busquedas";

/** La cadena tal cual: la instantánea de `useSyncExternalStore` tiene que ser estable. */
export function leerBusquedasCrudas(): string | null {
  try {
    return localStorage.getItem(CLAVE_BUSQUEDAS);
  } catch {
    return null;
  }
}

export function guardarBusquedas(lista: string[]) {
  try {
    if (lista.length === 0) localStorage.removeItem(CLAVE_BUSQUEDAS);
    else localStorage.setItem(CLAVE_BUSQUEDAS, JSON.stringify(lista));
  } catch {
    // Modo privado o almacenamiento bloqueado: se pierde al cerrar, nada más.
  }
  window.dispatchEvent(new Event(EVENTO));
}

/** Avisa al cambiar aquí o en otra pestaña. */
export function suscribirBusquedas(avisar: () => void) {
  window.addEventListener(EVENTO, avisar);
  window.addEventListener("storage", avisar);
  return () => {
    window.removeEventListener(EVENTO, avisar);
    window.removeEventListener("storage", avisar);
  };
}
