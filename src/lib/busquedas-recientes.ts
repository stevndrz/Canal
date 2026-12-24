import { interpretarLista } from "@/lib/almacen-local";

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
  return (interpretarLista<unknown>(crudo) ?? [])
    .filter((item): item is string => typeof item === "string")
    .slice(0, MAX_BUSQUEDAS);
}
