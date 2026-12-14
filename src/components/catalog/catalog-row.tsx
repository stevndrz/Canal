"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { conEnLista, conProgreso, type CardItem } from "@/lib/media-item";
import { useProgreso } from "@/hooks/use-progreso";
import { useWatchlist } from "@/hooks/use-watchlist";
import { MediaCard } from "@/components/media/media-card";
import { MediaRail } from "@/components/media/media-rail";

/**
 * El catálogo con las piezas de Inicio (`MediaRail`, `MediaCard`): trae tamaños
 * fluidos, mando y recorte de pintado ya resueltos.
 */
function abrir(router: ReturnType<typeof useRouter>, card: CardItem) {
  const [mediaType, ...resto] = card.key.split("-");
  router.push(`/peliculas/${mediaType}/${resto.join("-")}`);
}

/** Función estable: una nueva por render anularía el `memo` de `MediaCard`. */
export function useAbrirTitulo() {
  const router = useRouter();
  return useCallback((card: CardItem) => abrir(router, card), [router]);
}

/** Resultados en rejilla, no en carril: recorrer una búsqueda en horizontal con mando es peor. */
export function CatalogGrid({ tarjetas }: { tarjetas: CardItem[] }) {
  const onAbrir = useAbrirTitulo();
  // «Mi lista» vive en localStorage: no se puede saber en el servidor que
  // sirvió estas tarjetas, así que se marca aquí, en el navegador.
  const { ids } = useWatchlist();
  const marcadas = useMemo(() => tarjetas.map((tarjeta) => conEnLista(tarjeta, ids)), [tarjetas, ids]);
  return (
    <div className="grid-results">
      {marcadas.map((card) => (
        <MediaCard key={card.key} item={card} onOpen={onAbrir} posterMode />
      ))}
    </div>
  );
}

/** Una fila ya convertida a tarjetas. Ver `FilaDeTarjetas`. */
export interface FilaDeTarjetas {
  title: string;
  href?: string;
  tarjetas: CardItem[];
}

/**
 * Recibe tarjetas, no fichas de TMDB: este archivo es de cliente y todo lo que
 * recibe se serializa. Progreso y «Mi lista» se añaden aquí porque viven en el aparato.
 */
export function CatalogRows({ filas, apaisada = false }: { filas: FilaDeTarjetas[]; apaisada?: boolean }) {
  const onAbrir = useAbrirTitulo();
  const { memoria } = useProgreso();
  const { ids } = useWatchlist();
  const filasMarcadas = useMemo(
    () =>
      filas.map((fila) => ({
        ...fila,
        tarjetas: fila.tarjetas.map((tarjeta) => conEnLista(conProgreso(tarjeta, memoria), ids)),
      })),
    [filas, memoria, ids],
  );
  return (
    <>
      {/* `apaisada`: la primera fila en 16:9, la protagonista bajo el héroe
        (ver `CatalogSearch.destacada`). Las demás siguen en cartel, que cabe
        más y se reconoce antes desde el sofá. */}
      {filasMarcadas.map((fila, i) => (
        <MediaRail
          key={fila.title}
          apaisado={apaisada && i === 0}
          title={fila.title}
          href={fila.href}
          items={fila.tarjetas}
          onOpen={onAbrir}
          posterMode
        />
      ))}
    </>
  );
}
