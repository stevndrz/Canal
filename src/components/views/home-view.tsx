"use client";

import { Suspense, use, useMemo, useCallback } from "react";
import type { Channel } from "@/lib/types";
import type { FilaDeTarjetas } from "@/components/catalog/catalog-row";
import { channelToCard, conProgreso, enCursoACard, type CardItem } from "@/lib/media-item";
import { useProgreso } from "@/hooks/use-progreso";
import { useContinuar } from "@/hooks/use-continuar";
import { QUE_SE_PINTA, recuentosDeLista } from "@/lib/canales-empaquetados";
import { publicConfig } from "@/lib/config";
import { claveDeTema } from "@/lib/temas";
import {
  claveDeRecuento,
  fichaDe,
  normalizarCasa,
  rielesDeInicio,
  type RielDeInicio,
} from "@/lib/secciones-canales";
import { MediaRail } from "@/components/media/media-rail";
import { FilaCasa } from "./fila-casa";

interface HomeViewProps {
  channels: Channel[];
  tuned: Channel | null;
  favorites: Set<number>;
  recents: Channel[];
  /** Los canales de cajón, configurados una vez y iguales en todos los aparatos. */
  deLaCasa: Channel[];
  catalog: Promise<FilaDeTarjetas[]>;
  /** Sintonizar sin salir de Inicio: cambia el canal de la tarjeta de arriba. */
  onSelect: (channel: Channel) => void;
  onOpenTitle: (mediaType: string, id: string) => void;
  /** El shell ya pintó la señal en directo encima; no repetir el hueco. */
  sinHueco?: boolean;
}

/** De `QUE_SE_PINTA`: son también los que el servidor manda en el HTML; tocar solo uno dejaría huecos. */
const MAX_GRUPOS = QUE_SE_PINTA.grupos;
const MAX_POR_RIEL = QUE_SE_PINTA.porGrupo;

/**
 * Inicio: la señal en directo arriba y lo demás debajo. CanalCasa va de tele en vivo;
 * la pantalla completa es una decisión, no la puerta de entrada.
 */
export function HomeView({
  channels,
  tuned,
  favorites,
  recents,
  deLaCasa,
  catalog,
  onSelect,
  onOpenTitle,
  sinHueco,
}: HomeViewProps) {
  const favoriteChannels = useMemo(
    () => channels.filter((channel) => favorites.has(channel.id)),
    [channels, favorites],
  );

  /** Rieles de canales ordenados como en el servidor, para que no abran con huecos. */
  const casa = useMemo(() => normalizarCasa(publicConfig.canalesDeCasa), []);
  const grupos = useMemo(
    () => rielesDeInicio(channels, fichaDe, casa, { porRiel: MAX_POR_RIEL }).slice(0, MAX_GRUPOS),
    [channels, casa],
  );

  /* Estables: un manejador nuevo anulaba el `memo` y repintaba ~200 tarjetas. */
  const abrirCanal = useCallback(
    (card: CardItem) => {
      const canal = channels.find((channel) => `canal-${channel.id}` === card.key);
      // Cambia lo que suena arriba; ir a pantalla completa se pide aparte.
      if (canal) onSelect(canal);
    },
    [channels, onSelect],
  );

  /** Una vez: `channelToCard` da objetos nuevos y la tarjeta memoizada se repintaba igual. */
  const tarjetasRecientes = useMemo(() => recents.map((c) => channelToCard(c)), [recents]);
  const tarjetasFavoritas = useMemo(
    () => favoriteChannels.map((c) => channelToCard(c)),
    [favoriteChannels],
  );
  const rielesDeCanal = useMemo(() => {
    // Los totales de la lista COMPLETA aunque `channels` sea aún el recorte
    // del HTML: «Ver los 527», no «Ver los 20». Ver `recuentosDeLista`.
    const recuentos = recuentosDeLista(channels);
    return grupos.map(({ riel, items, total }) => ({
      riel,
      total: Math.max(
        total,
        recuentos?.get(claveDeRecuento(riel.region ?? null, riel.tema ?? null)) ?? 0,
      ),
      tarjetas: items.map((c) => channelToCard(c)),
    }));
  }, [grupos, channels]);

  /** «Ver los N ›» por la URL que `dashboard.tsx` ya atiende, con `replaceState` sin recargar. */
  const verSeccion = useCallback((riel: RielDeInicio) => {
    const destino = riel.region
      ? `seccion=${riel.region}`
      : riel.tema
        ? `tema=${claveDeTema(riel.tema)}`
        : "";
    const ir = () =>
      window.history.replaceState(null, "", `${window.location.pathname}?vista=canales&${destino}`);
    // Si la URL ya dijera «canales», el shell no vería ningún cambio: se
    // limpia primero y se pide en el fotograma siguiente.
    if (new URLSearchParams(window.location.search).get("vista") === "canales") {
      window.history.replaceState(null, "", window.location.pathname);
      window.setTimeout(ir, 0);
    } else {
      ir();
    }
  }, []);

  const tunedKey = tuned ? `canal-${tuned.id}` : null;

  return (
    /* Sin `has-section-heading`: pone el hueco superior a cero y la tarjeta quedaba bajo la barra. */
    <div className={sinHueco ? "screen sin-hueco" : "screen"}>
      {/* No es un riel: son tres, son siempre los mismos y no va a haber un
          cuarto. Ver `fila-casa.tsx`. */}
      <FilaCasa canales={deLaCasa} tunedId={tuned?.id ?? null} onSelect={onSelect} />

      {/* Historial, no oferta: informan, no invitan. De ahí el modo compacto —
          son un buen recurso cuando hace falta y no tienen por qué ocupar
          como las secciones que sí están proponiendo algo.

          «Canales recientes» y no «Seguir viendo», que es como se llamaba:
          desde que la pantalla también ofrece continuar una serie, dos filas
          con el mismo nombre a dos dedos de distancia no se distinguían. Esta
          son canales; la otra, cine y series. */}
      <MediaRail
        compacto
        title="Canales recientes"
        items={tarjetasRecientes}
        onOpen={abrirCanal}
        activeKey={tunedKey}
      />

      {/* «Mis canales», como en Canales: lo que se marca con la estrella. */}
      <MediaRail
        compacto
        title="Mis canales"
        items={tarjetasFavoritas}
        onOpen={abrirCanal}
        count={favoriteChannels.length > 0 ? `${favoriteChannels.length}` : undefined}
        activeKey={tunedKey}
      />

      {rielesDeCanal.map(({ riel, total, tarjetas }) => (
        <MediaRail
          key={riel.clave}
          title={riel.titulo}
          items={tarjetas}
          onOpen={abrirCanal}
          count={total.toLocaleString("es-GT")}
          activeKey={tunedKey}
          verTodos={
            total > tarjetas.length
              ? { total, de: riel.titulo, onClick: () => verSeccion(riel) }
              : undefined
          }
        />
      ))}

      <Suspense fallback={null}>
        <CineDeInicio catalog={catalog} onOpenTitle={onOpenTitle} />
      </Suspense>
    </div>
  );
}

function CineDeInicio({ catalog: pendiente, onOpenTitle }: Pick<HomeViewProps, "catalog" | "onOpenTitle">) {
  const catalog = use(pendiente);
  /** El progreso vive en el aparato; memoizado porque `MediaRail` compara por identidad. */
  const { memoria: progreso } = useProgreso();

  /** De su propia memoria: el progreso no se lee de un iframe ajeno y la fila salía vacía. */
  const { enCurso } = useContinuar();
  const continuarViendo = useMemo(
    () => enCurso.map((entrada) => enCursoACard(entrada, progreso)),
    [enCurso, progreso],
  );

  const catalogoConProgreso = useMemo(
    () =>
      catalog.map((fila) => ({
        ...fila,
        tarjetas: fila.tarjetas.map((tarjeta) => conProgreso(tarjeta, progreso)),
      })),
    [catalog, progreso],
  );

  const abrirFicha = useCallback(
    (card: CardItem) => {
      const [mediaType, ...resto] = card.key.split("-");
      onOpenTitle(mediaType, resto.join("-"));
    },
    [onOpenTitle],
  );

  return (
    <>
      {/* Antes de los rieles curados: quien dejó una serie a medias entra a
          seguirla, no a que le propongan otra cosa. Va bajo el encabezado de
          «Películas y series» y no arriba del todo porque esta app abre con
          televisión en vivo — la señal manda, y esto es la primera cosa de la
          sección de catálogo, no de la pantalla. */}
      {(continuarViendo.length > 0 || catalog.length > 0) && (
        <>
          <section className="section-heading library-heading">
            <div className="library-title-block">
              <p className="eyebrow">Además de la televisión en vivo</p>
              <h2>Películas y series</h2>
            </div>
          </section>

          <MediaRail
            compacto
            title="Seguir viendo"
            items={continuarViendo}
            onOpen={abrirFicha}
            posterMode
          />

          {/* Ya vienen convertidas del servidor: ver `page.tsx`. Lo único que
              se les añade aquí es la barra de por dónde iba cada una, que solo
              se puede saber en el navegador. */}
          {catalogoConProgreso.map((fila) => (
            <MediaRail
              key={fila.title}
              title={fila.title}
              href={fila.href}
              items={fila.tarjetas}
              onOpen={abrirFicha}
              posterMode
            />
          ))}
        </>
      )}
    </>
  );
}
