"use client";

import Link from "next/link";
import { GeneroPanel } from "./genero-panel";
import type { TmdbGenre } from "@/lib/catalog/tmdb";
import type { OrdenCatalogo } from "@/lib/catalog/discover";

/**
 * Filtros de tipo y género: pocas paradas de foco (los géneros van en un panel).
 * Son enlaces, no estado: se comparten y Atrás los deshace.
 */
export type MediaFilter = "todo" | "movie" | "tv";

const TIPOS: { id: MediaFilter; label: string }[] = [
  { id: "todo", label: "Todo" },
  { id: "movie", label: "Películas" },
  { id: "tv", label: "Series" },
];

/** La misma píldora que las temporadas, pensada para mando (44px de alto mínimo). */
function chip(activo: boolean): string {
  return `catalogo-chip ${activo ? "is-active" : ""}`;
}

export interface GenerosValidos {
  movie: Set<number>;
  tv: Set<number>;
}

/**
 * La URL conservando el otro filtro y el orden. Suelta el género si el tipo destino
 * no lo tiene, o la rejilla saldría vacía sin explicación.
 */
function href(
  base: string,
  /** Si el tipo va en la URL: solo en Anime. En las otras lo fija la ruta. */
  conTipos: boolean,
  tipo: MediaFilter,
  genero: number | null,
  validos: GenerosValidos | undefined,
  orden: OrdenCatalogo,
  plataforma: number | null = null
): string {
  const params = new URLSearchParams();
  if (conTipos && tipo !== "todo") params.set("tipo", tipo);

  const aplica =
    genero === null ||
    !validos ||
    (tipo === "todo" ? validos.movie.has(genero) || validos.tv.has(genero) : validos[tipo].has(genero));
  if (genero && aplica) params.set("genero", String(genero));
  if (orden !== "populares") params.set("orden", orden);
  if (plataforma) params.set("plataforma", String(plataforma));

  const cadena = params.toString();
  return cadena ? `${base}?${cadena}` : base;
}

export function CatalogFilters({
  base,
  conTipos,
  tipo,
  genero,
  generos,
  generosValidos,
  orden = "populares",
  plataforma = null,
}: {
  /** La ruta de la sección: `/peliculas`, `/series` o `/anime`. */
  base: string;
  /** Solo en Anime, que trae las dos cosas; en Películas y Series lo dice la sección. */
  conTipos: boolean;
  tipo: MediaFilter;
  genero: number | null;
  generos: TmdbGenre[];
  generosValidos?: GenerosValidos;
  /** Se conserva en los enlaces para que cambiar de género no resetee el orden. */
  orden?: OrdenCatalogo;
  /** Netflix, Prime Video…: también se conserva al cambiar de tipo o género. */
  plataforma?: number | null;
}) {
  /* A la izquierda, en el margen del héroe: centrada, el mando caía donde quisiera. */
  return (
    <div className="catalogo-pildoras" role="group" aria-label="Filtros del catálogo">
      {conTipos && TIPOS.map(({ id, label }) => (
        <Link
          key={id}
          data-nav="button"
          href={href(base, conTipos, id, genero, generosValidos, orden, plataforma)}
          aria-current={tipo === id ? "true" : undefined}
          className={chip(tipo === id)}
        >
          {label}
        </Link>
      ))}

      {generos.length > 0 && (
        <GeneroPanel
          generos={generos}
          activo={genero}
          hrefDe={(id) => href(base, conTipos, tipo, id, generosValidos, orden, plataforma)}
        />
      )}
    </div>
  );
}
