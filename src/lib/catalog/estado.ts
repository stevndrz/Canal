/**
 * El estado del catálogo, una vez: `listo`, `sin-configurar` (sin credencial, no se arregla
 * reintentando) o `no-disponible` (TMDB no contestó). Antes todo era `[]`.
 */
export type EstadoCatalogo = "listo" | "sin-configurar" | "no-disponible";

/** Basta una fila para `listo`, y lo de `catalog.json` cuenta aunque falte TMDB. */
export function estadoDelCatalogo({
  configurado,
  filasConTitulos,
  propias = 0,
}: {
  /** Hay credencial de TMDB. */
  configurado: boolean;
  /** Cuántas filas de TMDB llegaron con algún título. */
  filasConTitulos: number;
  /** Cuántos títulos escritos a mano hay en `catalog.json`. */
  propias?: number;
}): EstadoCatalogo {
  if (filasConTitulos > 0 || propias > 0) return "listo";
  return configurado ? "no-disponible" : "sin-configurar";
}
