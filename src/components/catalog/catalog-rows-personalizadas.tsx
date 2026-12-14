"use client";

import { useMemo } from "react";
import { MediaRail } from "@/components/media/media-rail";
import { CatalogRows, useAbrirTitulo, type FilaDeTarjetas } from "./catalog-row";
import { enCursoACard, enMiLista } from "@/lib/media-item";
import { useProgreso } from "@/hooks/use-progreso";
import { useContinuar } from "@/hooks/use-continuar";
import { useWatchlist } from "@/hooks/use-watchlist";

/**
 * Filas de `/peliculas` con «Seguir viendo» y «Mi lista», que viven en el aparato.
 * «Seguir viendo» sale de su propia memoria para no perder lo encontrado buscando.
 */
export function CatalogRowsPersonalizadas({
  filas,
  sinPrimera = false,
}: {
  filas: FilaDeTarjetas[];
  /** La primera ya se pinta arriba (`CatalogSearch.destacada`); «Mi lista» la sigue mirando. */
  sinPrimera?: boolean;
}) {
  const { memoria } = useProgreso();
  const { enCurso } = useContinuar();
  const { ids } = useWatchlist();
  const onAbrir = useAbrirTitulo();

  const continuar = useMemo(
    () => enCurso.map((entrada) => enCursoACard(entrada, memoria)),
    [enCurso, memoria],
  );
  const miLista = useMemo(() => enMiLista(filas, ids), [filas, ids]);
  /** Memoizado: un `slice` nuevo por render rehace las tarjetas de todas las filas. */
  const resto = useMemo(() => (sinPrimera ? filas.slice(1) : filas), [filas, sinPrimera]);

  return (
    <>
      {/* Historial, no oferta: mismo criterio que «Seguir viendo» de Inicio. */}
      <MediaRail compacto title="Seguir viendo" items={continuar} onOpen={onAbrir} posterMode />
      <MediaRail title="Mi lista" items={miLista} onOpen={onAbrir} posterMode />
      <CatalogRows filas={resto} />
    </>
  );
}
