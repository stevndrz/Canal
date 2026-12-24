/** Filtros y página del catálogo, tal como vienen en la URL: cualquiera puede escribir lo que sea. */

const CAMPOS = ["q", "tipo", "genero", "pagina", "orden", "plataforma"] as const;
type Campo = (typeof CAMPOS)[number];

/** Un parámetro repetido (`?q=a&q=b`) llega como array. */
export type FiltroDeUrl = Partial<Record<Campo, string | string[]>>;

/** Un texto por campo, el primero: el mismo que lee el buscador (`URLSearchParams.get`). */
export function leerFiltro(crudo: FiltroDeUrl): Partial<Record<Campo, string>> {
  return Object.fromEntries(
    CAMPOS.map((campo) => {
      const valor = crudo[campo];
      return [campo, Array.isArray(valor) ? valor[0] : valor];
    }),
  );
}

/** El tope de TMDB. */
const ULTIMA_PAGINA = 500;

/** Entera y acotada: con `?pagina=2.5` TMDB contesta un error y la pantalla salía vacía. */
export function leerPagina(valor: string | undefined): number {
  const pagina = Math.trunc(Number(valor)) || 1;
  return Math.min(Math.max(pagina, 1), ULTIMA_PAGINA);
}
