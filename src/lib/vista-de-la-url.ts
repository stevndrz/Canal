import type { ViewId } from "./types";

/** Las que se pueden pedir con `?vista=`. `player` no: a pantalla completa se llega eligiendo un canal. */
const VISTAS: readonly ViewId[] = ["home", "canales", "buscar", "fuente", "ajustes"];

/** Una que no existe (un enlace viejo o mal copiado) dejaba la barra y la pantalla vacía. */
export function vistaDeLaUrl(valor: string | null): ViewId | null {
  return VISTAS.find((vista) => vista === valor) ?? null;
}
