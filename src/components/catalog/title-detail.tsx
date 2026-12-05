"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { TopNav } from "@/components/shell/top-nav";
import { MediaRail } from "@/components/media/media-rail";
import { FichaColumnas } from "./ficha-columnas";
import { FichaEpisodios } from "./ficha-episodios";
import { FichaPortada } from "./ficha-portada";
import { FichaReproductor } from "./ficha-reproductor";
import { SalaSuave } from "./sala-suave";
import type { PlaybackSource, ResolvedCatalogItem, ResolvedEpisode } from "@/lib/catalog/types";
import { NavegacionCatalogo } from "./navegacion-catalogo";
import { useAbrirTitulo } from "./catalog-row";
import { useAnotarEnCurso } from "@/hooks/use-continuar";
import { useEpisodiosVistos } from "@/hooks/use-episodios-vistos";
import { siguientePorVer } from "@/lib/episodios-vistos";
import type { ServidorStream } from "@/lib/resolvers/types";
import { claveCatalogo, type CardItem } from "@/lib/media-item";
import { formatearDuracion } from "@/lib/catalog/formato";
import { useAppDeAndroid } from "@/hooks/use-app-de-android";

/**
 * Ficha de un título: decide qué se reproduce; pintan `FichaPortada`, `FichaReproductor`,
 * `FichaColumnas` y `FichaEpisodios`. En series, los episodios van antes que la sinopsis.
 */
export function TitleDetail({
  item,
  episodes,
  selectedSeason,
  enTelevisor,
  servidoresIniciales,
  enLatino,
  recomendados,
}: {
  item: ResolvedCatalogItem;
  episodes: ResolvedEpisode[];
  selectedSeason: number;
  /** Lo decide el servidor con el `User-Agent`. Ver la página de la ficha. */
  enTelevisor: boolean;
  /** Ya comprobados en el servidor, para que el primer fotograma no sea un «Not Found». */
  servidoresIniciales?: ServidorStream[];
  /** Episodios de la temporada que Vimeus tiene en latino; `null` = no se sabe. */
  enLatino?: number[] | null;
  /** Ya en tarjeta desde el servidor, para no serializar la ficha entera de cada recomendación. */
  recomendados?: CardItem[];
}) {
  const isSeries = item.mediaType === "tv";
  const abrirRecomendado = useAbrirTitulo();

  /**
   * La misma clave que la tarjeta, una sola vez: de ella cuelgan progreso, vistos y
   * «Seguir viendo», y rehacerla desde el `tmdbId` las rompía.
   */
  const claveBase = claveCatalogo(item);

  /** Abre en el primero sin ver, no en el piloto visto hace semanas. */
  const { ids: vistos } = useEpisodiosVistos();
  const primero = useMemo(
    () => (isSeries ? siguientePorVer(vistos, claveBase, episodes) : null),
    [isSeries, vistos, claveBase, episodes],
  );

  const [elegido, setElegido] = useState<ResolvedEpisode | null>(null);
  // Derivado en el render y no copiado en un efecto: `vistos` llega vacío al principio
  // y sincronizarlo reiniciaría el vídeo.
  const selectedEpisode = elegido ?? primero;

  // Qué se reproduce ahora mismo: el episodio elegido en series, el título en
  // películas. Los episodios pueden traer su propia fuente (otro doblaje).
  const activeSource: PlaybackSource = isSeries
    ? (selectedEpisode?.source ?? item.source)
    : item.source;

  /** Se anota al abrir y no en el reproductor: casi siempre es un iframe y no da posición. */
  const anotar = useAnotarEnCurso();
  useEffect(() => {
    anotar({
      clave: claveBase,
      mediaType: item.mediaType,
      id: item.id,
      titulo: item.title,
      poster: item.poster,
      backdrop: item.backdrop,
      temporada: isSeries ? (selectedEpisode?.season ?? selectedSeason) : undefined,
      episodio: isSeries ? selectedEpisode?.episode : undefined,
      tituloEpisodio: isSeries ? selectedEpisode?.title : undefined,
    });
  }, [anotar, claveBase, item, isSeries, selectedEpisode, selectedSeason]);

  /**
   * Modo cine: el reproductor a pantalla completa, solo de arranque en el cascarón de la tele.
   * Es estado y no ruta, para que el vídeo no se reinicie.
   */
  const [modoCine, setModoCine] = useState(enTelevisor);
  const salirDelCine = useCallback(() => setModoCine(false), []);
  /** En la app de Android Atrás llega siempre: el botón de salir sobra y tapaba el menú del servidor. */
  const atrasLlega = useAppDeAndroid();

  /** «Reproducir»: modo cine en la tele; fuera de ella, bajar al vídeo, que ya está en la página. */
  const refSlot = useRef<HTMLDivElement | null>(null);
  const reproducir = useCallback(() => {
    if (enTelevisor) {
      setModoCine(true);
      return;
    }
    // Por ref y no por id: `<Activity>` puede tener otra ficha oculta en el
    // DOM con el mismo marcado.
    refSlot.current?.scrollIntoView({ block: "start" });
  }, [enTelevisor]);

  /**
   * Al salir del modo cine el foco vuelve a «Reproducir»: si no, caía en `<body>`. En la
   * transición y no al montar, para no pisar el foco que ya hay.
   */
  const refReproducir = useRef<HTMLButtonElement | null>(null);
  const cineAntes = useRef(modoCine);
  useEffect(() => {
    const salio = cineAntes.current && !modoCine;
    cineAntes.current = modoCine;
    if (!salio) return;
    const destino =
      refReproducir.current ??
      document.querySelector<HTMLElement>(".ficha-acciones [data-nav]");
    // `offsetParent` filtra las copias ocultas que `<Activity>` deja en el
    // DOM con `display: none`.
    if (destino && destino.offsetParent !== null) destino.focus({ preventScroll: false });
  }, [modoCine]);

  const elegirEpisodio = useCallback(
    (episode: ResolvedEpisode) => {
      setElegido(episode);
      // Elegir otro episodio en TV vuelve a llenar la pantalla con él: es la
      // misma acción que abrir el título la primera vez.
      if (enTelevisor) setModoCine(true);
    },
    [enTelevisor],
  );

  return (
    /* Mando fuera del shell; en modo cine, Atrás cierra el reproductor y no va a Inicio. */
    <NavegacionCatalogo subirAlAbrir onBack={modoCine ? salirDelCine : undefined}>
    <div className="app-shell">
      {!modoCine && <TopNav />}

      {!modoCine && (
        <FichaPortada
          item={item}
          isSeries={isSeries}
          minutos={formatearDuracion(item.duracion)}
          /* El atajo a capítulos en la portada: en el teléfono no se sabía que la lista existía. */
          episodioActual={
            isSeries && selectedEpisode
              ? { temporada: selectedEpisode.season, episodio: selectedEpisode.episode }
              : null
          }
          onReproducir={reproducir}
          refReproducir={refReproducir}
          enTelevisor={enTelevisor}
        />
      )}

      <div ref={refSlot} className={modoCine ? "ficha-cine" : "ficha-reproductor-slot"}>
        <FichaReproductor
          fuente={activeSource}
          titulo={item.title}
          claveBase={claveBase}
          tmdbId={item.tmdbId ?? null}
          mediaType={item.mediaType}
          temporada={selectedEpisode?.season ?? selectedSeason}
          episodio={selectedEpisode?.episode ?? 1}
          enTelevisor={enTelevisor}
          servidoresIniciales={servidoresIniciales}
          pantallaLimpia={modoCine}
          onSalir={salirDelCine}
          /** Solo se afirma el audio si se rodó en español: ningún proveedor publica sus pistas. */
          spokenInSpanish={item.originalLanguage === "es"}
        />

        {/* Solo donde el vídeo no es nuestro (un iframe) y fuera del modo
            cine, que ocupa la pantalla: en la tele, el teléfono hace de mando. */}
        {!modoCine && item.tmdbId && activeSource?.kind !== "manual" && (
          <SalaSuave
            titulo={{
              ruta: `/peliculas/${item.mediaType}/${item.id}${selectedEpisode ? `?t=${selectedEpisode.season}` : ""}`,
              nombre: selectedEpisode ? `${item.title} · T${selectedEpisode.season}E${selectedEpisode.episode}` : item.title,
            }}
          />
        )}

        {/* Con ratón o con el dedo, Atrás no existe: sin este botón, salir
            del modo cine solo funcionaría con un mando. */}
        {modoCine && !atrasLlega && (
          <button
            type="button"
            data-nav="button"
            className="ficha-cine-salir"
            onClick={salirDelCine}
          >
            <ArrowLeft aria-hidden="true" />
            Volver a la ficha
          </button>
        )}
      </div>

      {!modoCine && (
        <div className="ficha-cuerpo">
          {isSeries && (
            <FichaEpisodios
              item={item}
              claveBase={claveBase}
              episodes={episodes}
              enLatino={enLatino ?? null}
              selectedSeason={selectedSeason}
              selectedEpisode={selectedEpisode}
              onSelectEpisode={elegirEpisodio}
            />
          )}

          <FichaColumnas
            item={item}
            isSeries={isSeries}
            minutos={formatearDuracion(item.duracion)}
            enTelevisor={enTelevisor}
          />
        </div>
      )}

      {/* Fuera de `.ficha-cuerpo` y no dentro: ese contenedor ya pone su
          propio `--margen` como padding, y `.rail` pone el suyo — anidados,
          el carril habría quedado con el doble de sangría a la izquierda que
          el resto de la ficha. Directo en `.app-shell`, como en Inicio y en
          el catálogo. `MediaRail` no se anuncia sola cuando TMDB no tiene
          ninguna recomendación para este título. */}
      {!modoCine && (
        <MediaRail
          title="También te puede interesar"
          items={recomendados ?? []}
          onOpen={abrirRecomendado}
          posterMode
        />
      )}
    </div>
    </NavegacionCatalogo>
  );
}
