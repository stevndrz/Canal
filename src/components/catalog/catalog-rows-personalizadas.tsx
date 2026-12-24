"use client";

import { useMemo } from "react";
import { MediaRail } from "@/components/media/media-rail";
import { CatalogRows, useAbrirTitulo, type FilaDeTarjetas } from "./catalog-row";
import { enCursoACard, enMiLista } from "@/lib/media-item";
import { useProgreso } from "@/hooks/use-progreso";
import { useContinuar } from "@/hooks/use-continuar";
import { useRecordarTarjetas, useWatchlist } from "@/hooks/use-watchlist";

/**
 * Filas de `/peliculas` con «Seguir viendo» y «Mi lista», que viven en el aparato.
 * «Seguir viendo» sale de su propia memoria para no perder lo encontrado buscando.
 */
export function CatalogRowsPersonalizadas({ filas }: { filas: FilaDeTarjetas[] }) {
  const { memoria } = useProgreso();
  const { enCurso } = useContinuar();
  const { ids } = useWatchlist();
  const onAbrir = useAbrirTitulo();
  useRecordarTarjetas(filas);

  const continuar = useMemo(
    () => enCurso.map((entrada) => enCursoACard(entrada, memoria)),
    [enCurso, memoria],
  );
  const miLista = useMemo(() => enMiLista(filas, ids), [filas, ids]);

  return (
    <>
      {/* Historial, no oferta: mismo criterio que «Seguir viendo» de Inicio. */}
      <MediaRail compacto title="Seguir viendo" items={continuar} onOpen={onAbrir} posterMode />
      <MediaRail title="Mi lista" items={miLista} onOpen={onAbrir} posterMode />
      <CatalogRows filas={filas} />
    </>
  );
}
