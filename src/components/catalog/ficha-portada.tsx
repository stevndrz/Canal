"use client";

import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, Ref } from "react";
import { ArrowLeft, Bookmark, BookmarkCheck, Film, ListVideo, Play, Star } from "lucide-react";
import type { ResolvedCatalogItem } from "@/lib/catalog/types";
import { formatearNota } from "@/lib/catalog/formato";
import { enTamano } from "@/lib/catalog/imagen-tmdb";
import { catalogToCard, claveCatalogo } from "@/lib/media-item";
import { rutaDeTipo } from "@/lib/catalog/secciones";
import { largoDeTitulo } from "@/lib/catalog/largo-titulo";
import { useWatchlist } from "@/hooks/use-watchlist";

/**
 * Cabecera de la ficha. Acciones como iconos de ancho fijo (las píldoras de texto no
 * cabían en 393px) bajo el título, con «Reproducir» delante: lleva al vídeo.
 */

export function FichaPortada({
  item,
  isSeries,
  minutos,
  episodioActual,
  onReproducir,
  refReproducir,
  enTelevisor = false,
}: {
  item: ResolvedCatalogItem;
  isSeries: boolean;
  /** Duración ya formateada; la calcula quien conoce la ficha entera. */
  minutos: string | null;
  /** Capítulo actual de la serie, para etiquetar el atajo con «T1 E4». */
  episodioActual?: { temporada: number; episodio: number } | null;
  /** Lo que hace «Reproducir»: modo cine en la tele, bajar al vídeo fuera de ella. */
  onReproducir?: () => void;
  /** Para devolverle el foco al salir del modo cine. */
  refReproducir?: Ref<HTMLButtonElement>;
  /** En la tele no se ofrece el tráiler: abre YouTube y el mando no sabe volver. */
  enTelevisor?: boolean;
}) {
  // «Mi lista» vive en localStorage: no se puede saber en el servidor si este
  // título ya está marcado, así que el estado se lee aquí, al montar.
  const { ids, toggle } = useWatchlist();
  const clave = claveCatalogo(item);
  const enLista = ids.has(clave);

  return (
    <div
      className={`ficha-portada ${item.backdrop ? "con-fondo" : ""}`}
      // Dos tamaños del fondo; la hoja elige con una media query (`w780` en el
      // teléfono). Ver `imagen-tmdb.ts`.
      style={
        item.backdrop
          ? ({
              "--fondo-ficha": `url(${item.backdrop})`,
              "--fondo-ficha-movil": `url(${enTamano(item.backdrop, "w780")})`,
            } as CSSProperties)
          : undefined
      }
    >
      <div className="ficha-cabecera">
        <Link href={rutaDeTipo(item.mediaType)} data-nav="button" className="ficha-volver" aria-label="Volver al catálogo">
          <ArrowLeft aria-hidden="true" />
        </Link>

        <div className="ficha-titular">
          {item.poster && (
            <Image
              src={item.poster}
              alt=""
              width={342}
              height={513}
              className="ficha-poster"
              priority
            />
          )}

          <div className="ficha-datos">
            <h1 data-largo={largoDeTitulo(item.title)}>{item.title}</h1>
            {item.tagline && <p className="ficha-tagline">{item.tagline}</p>}

            <div className="ficha-meta">
              {item.year && <span>{item.year}</span>}
              {minutos && <span>{minutos}</span>}
              {item.rating !== null && item.rating > 0 && (
                <span className="ficha-nota" aria-label={`Valoración ${formatearNota(item.rating)} sobre 10`}>
                  <Star aria-hidden="true" fill="currentColor" />
                  {formatearNota(item.rating)}
                </span>
              )}
              <span className="ficha-tipo">{isSeries ? "Serie" : "Película"}</span>
            </div>

            {/* Texto separado por puntos y no píldoras: tres géneros en píldora
                son tres cajas más compitiendo con el título en una pantalla
                donde ya hay carátula, datos y acciones. Aquí informan sin
                pedir que los mires. */}
            {item.generos.length > 0 && (
              <p className="ficha-generos">{item.generos.join(" · ")}</p>
            )}

            {/* El resumen en la portada, como Apple TV: es lo que decide si se
                ve o no, y abajo del todo nadie lo leía. Tres líneas como mucho;
                entero sigue en «Sinopsis». */}
            {item.overview && <p className="ficha-resumen">{item.overview}</p>}
          </div>
        </div>

        <div className="ficha-acciones">
          {onReproducir && (
            <button
              ref={refReproducir}
              type="button"
              data-nav="button"
              className="primary ficha-reproducir"
              onClick={onReproducir}
            >
              <Play aria-hidden="true" fill="currentColor" />
              {isSeries && episodioActual
                ? `Ver T${episodioActual.temporada} E${episodioActual.episodio}`
                : "Reproducir"}
            </button>
          )}

          {/* Un ancla, no un botón: la lista está en la misma página y el
              navegador ya sabe llevarte a un `id`. Sin JavaScript, sin
              `scrollIntoView` y con Atrás funcionando. */}
          {isSeries && (
            <a href="#episodios" data-nav="button" className="ficha-accion">
              <span className="ficha-accion-icono">
                <ListVideo aria-hidden="true" />
              </span>
              <span className="ficha-accion-texto">
                {episodioActual
                  ? `T${episodioActual.temporada} E${episodioActual.episodio}`
                  : "Capítulos"}
              </span>
            </a>
          )}

          <button
            type="button"
            data-nav="button"
            className={`ficha-accion ${enLista ? "is-activa" : ""}`}
            onClick={() => toggle(clave, catalogToCard(item))}
            aria-pressed={enLista}
          >
            <span className="ficha-accion-icono">
              {enLista ? (
                <BookmarkCheck aria-hidden="true" fill="currentColor" />
              ) : (
                <Bookmark aria-hidden="true" />
              )}
            </span>
            <span className="ficha-accion-texto">{enLista ? "En mi lista" : "Mi lista"}</span>
          </button>

          {item.trailerUrl && !enTelevisor && (
            <a
              href={item.trailerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ficha-accion"
              data-nav="button"
            >
              <span className="ficha-accion-icono">
                <Film aria-hidden="true" />
              </span>
              <span className="ficha-accion-texto">Tráiler</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
