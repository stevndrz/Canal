"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { HomeView } from "@/components/views/home-view";
import type { FilaDeTarjetas } from "@/components/catalog/catalog-row";
import type { IndiceSecciones } from "@/lib/secciones-canales";
import type { Channel, PlaybackSettings, ViewId } from "@/lib/types";

/** Vistas diferidas: cada una en su chunk. `HomeView` es estática: diferirla sería un parpadeo. */
const LiveTvView = dynamic(
  () => import("@/components/livetv/live-tv-view").then((m) => m.LiveTvView),
  { loading: () => <VistaCargando /> },
);
const BuscarView = dynamic(
  () => import("@/components/views/buscar-view").then((m) => m.BuscarView),
  { loading: () => <VistaCargando /> },
);
const FuenteView = dynamic(
  () => import("@/components/views/fuente-view").then((m) => m.FuenteView),
  { loading: () => <VistaCargando /> },
);
const AjustesView = dynamic(
  () => import("@/components/views/ajustes-view").then((m) => m.AjustesView),
  { loading: () => <VistaCargando /> },
);

/**
 * Qué pantalla se pinta, con un `switch` exhaustivo sobre `ViewId`: con ocho `&&` seguidos,
 * olvidar una vista dejaba la pantalla en blanco sin error.
 */
export interface VistaActivaProps {
  view: ViewId;
  channels: Channel[];
  visible: Channel[];
  tuned: Channel | null;
  favorites: { ids: Set<number>; toggle: (id: number) => void; clear: () => void };
  recentChannels: Channel[];
  catalog: FilaDeTarjetas[];
  /** De la lista completa: `channels` puede ser aún el recorte del HTML. */
  recuentos: Map<string, number>;
  totalCanales: number;
  /** Los canales que se ven de cajón. Ver `publicConfig.canalesDeCasa`. */
  deLaCasa: Channel[];
  /** Los que han dejado de responder en este aparato. Ver `canales-caidos.ts`. */
  idsCaidos: Set<number>;
  /** Toda la lista por regiones y temas. Lo comparten el zapeo y Canales. */
  indice: IndiceSecciones;
  /** Solo de Buscar: Canales lleva su búsqueda y ninguna se cuela en la otra. */
  busqueda: string;
  settings: PlaybackSettings;
  m3uSource: string;
  onBusquedaChange: (texto: string) => void;
  onSelect: (canal: Channel) => void;
  onTune: (canal: Channel) => void;
  /** Sintonizar desde Buscar: los resultados pasan a ser el contexto de zapeo. */
  onTuneDesdeBusqueda: (canal: Channel, resultados: Channel[], titulo: string) => void;
  onPatchSettings: (patch: Partial<PlaybackSettings>) => void;
}

/** El armazón que envuelve a las vistas que aún no traen el suyo. */
const PANTALLA = "screen tv-safe";

/** Mismo armazón vacío mientras baja el chunk, para que no salte el layout. */
function VistaCargando() {
  // `data-vista-cargando`: el shell espera a que desaparezca para llevar el
  // foco del mando a la entrada de la vista (ver `dashboard.tsx`).
  return <div className={PANTALLA} aria-hidden="true" data-vista-cargando="" />;
}

/** Sugeridos antes de escribir: doce, para no enterrar el teclado en destinos. */
function sugeridos(
  deLaCasa: Channel[],
  recentChannels: Channel[],
  channels: Channel[],
): Channel[] {
  const vistos = new Set<number>();
  const lista: Channel[] = [];
  for (const canal of [...deLaCasa, ...recentChannels, ...channels.slice(0, 24)]) {
    if (vistos.has(canal.id)) continue;
    vistos.add(canal.id);
    lista.push(canal);
    if (lista.length === 12) break;
  }
  return lista;
}

export function VistaActiva(props: VistaActivaProps) {
  const router = useRouter();
  const { view } = props;
  /** Memoizados: un array nuevo en cada repintado del shell rehacía las fichas. */
  const { deLaCasa, recentChannels, channels } = props;
  const sugeridosDeBuscar = useMemo(
    () => sugeridos(deLaCasa, recentChannels, channels),
    [deLaCasa, recentChannels, channels],
  );

  switch (view) {
    case "home":
      return (
        <HomeView
          sinHueco
          channels={props.channels}
          tuned={props.tuned}
          favorites={props.favorites.ids}
          recents={props.recentChannels}
          deLaCasa={props.deLaCasa}
          catalog={props.catalog}
          onSelect={props.onSelect}
          onOpenTitle={(mediaType, id) => router.push(`/peliculas/${mediaType}/${id}`)}
        />
      );

    case "canales":
      return (
        <LiveTvView
          sinHueco
          recuentos={props.recuentos}
          totalCanales={props.totalCanales}
          deLaCasa={props.deLaCasa}
          idsCaidos={props.idsCaidos}
          visible={props.visible}
          indice={props.indice}
          tuned={props.tuned}
          favorites={props.favorites.ids}
          recents={props.recentChannels}
          onSelect={props.onSelect}
          onTune={props.onTune}
          onToggleFavorite={props.favorites.toggle}
        />
      );

    case "buscar":
      return (
        <BuscarView
          canales={props.visible}
          sugeridos={sugeridosDeBuscar}
          tunedId={props.tuned?.id ?? null}
          search={props.busqueda}
          onSearchChange={props.onBusquedaChange}
          onTune={props.onTuneDesdeBusqueda}
        />
      );

    case "fuente":
      return <FuenteView />;

    case "ajustes":
      return (
        <div className={PANTALLA}>
          <AjustesView
            settings={props.settings}
            onChange={props.onPatchSettings}
            channelCount={props.totalCanales}
            favoriteCount={props.favorites.ids.size}
            onClearFavorites={props.favorites.clear}
            onRefresh={() => router.refresh()}
            m3uSource={props.m3uSource}
          />
        </div>
      );

    // La pantalla completa no es una vista del contenido: la pinta el shell
    // por encima de todo, con su propio reproductor.
    case "player":
      return null;
  }
}
