import Link from "next/link";
import type { ReactNode } from "react";
import { Clock, Film, Info, Play, Star } from "lucide-react";
import type { ResolvedCatalogItem } from "@/lib/catalog/types";
import { formatearDuracion, formatearNota } from "@/lib/catalog/formato";
import { claveCatalogo } from "@/lib/media-item";
import { fondoResponsivo } from "@/lib/catalog/imagen-tmdb";
import { BotonMiLista } from "./boton-mi-lista";

/** Fondo ambiental desenfocado: a 300 px no se distingue y pesa 15 KB en vez de 300. */
function arteAmbiental(url: string): string {
  return url.replace(/\/t\/p\/[a-z0-9]+\//, "/t/p/w300/");
}

/**
 * Cabecera de Películas a sangre: desde el sofá, una rejilla pequeña es textura.
 * Degradado en diagonal, texto con ancho máximo, una acción grande y el resto en iconos.
 */
export function HeroDestacado({
  item,
  trailerUrl,
  logoUrl,
  pie,
}: {
  item: ResolvedCatalogItem;
  /** Aparte de `item`: las filas no traen vídeos, se pide solo para el héroe. */
  trailerUrl?: string | null;
  /** Logo del título en español o sin idioma; sin él, el título en texto. Ver `elegirLogo`. */
  logoUrl?: string | null;
  /** Los puntos del carrusel, en la misma fila: ↓ desde «Ver ahora» sigue yendo al buscador. */
  pie?: ReactNode;
}) {
  const arte = item.backdrop ?? item.poster;
  const ficha = `/peliculas/${item.mediaType}/${item.id}`;

  const duracion = formatearDuracion(item.duracion);
  const generos = item.generos?.slice(0, 2).join(" · ") || null;

  return (
    <>
      {/* El fondo de toda la página toma el color del título destacado, como
          la luz de la pantalla en una sala a oscuras. Es decoración pura:
          `aria-hidden` y sin foco. Ver `.cine-ambiente` en `catalogo.css`. */}
      {arte && (
        // El marco recorta el fondo ampliado: se salía y en el teléfono cortaba la barra de abajo.
        <div className="cine-ambiente-marco" aria-hidden="true">
          <div className="cine-ambiente" style={{ backgroundImage: `url(${arteAmbiental(arte)})` }} />
        </div>
      )}
      <section className="hero" aria-labelledby="hero-titulo">
        {arte && (
          // `<img>` sin diferir: es la primera imagen que se ve. Un solo fundido, en `.hero::after`:
          // tres solapados dejaban la foto muerta. `srcset`: ver `imagen-tmdb.ts`.
          <img className="hero-arte" {...fondoResponsivo(arte)} alt="" fetchPriority="high" />
        )}

        {/* Sin caja centrada de 1700 px: el texto arranca en `--margen`, el
          mismo borde que la cabecera y los rieles de debajo. Eran cuatro
          bordes izquierdos distintos en la misma pantalla. */}
        <div className="hero-copy">
          {/* Antetítulo de cartelera: qué es y de cuándo, antes del título.
            El año y el tipo viven aquí y ya no en la fila de datos. */}
          <p className="hero-antetitulo">
            <span className="hero-antetitulo-marca">Destacado</span>
            {item.year && <span>{item.year}</span>}
            <span>{item.mediaType === "tv" ? "Serie" : "Película"}</span>
          </p>

          <h2 className={`hero-titulo ${logoUrl ? "con-logo" : ""}`} id="hero-titulo">
            {logoUrl ? (
              // El logo ES el título: `alt` con el nombre, para el lector de
              // pantalla y por si la imagen no carga.
              <img className="hero-logo" src={logoUrl} alt={item.title} />
            ) : (
              item.title
            )}
          </h2>

          {item.tagline && <p className="hero-lema">{item.tagline}</p>}

          {/* Cada dato con su icono, que se reconoce antes de leerlo: la
            estrella es la nota, el calendario el año, el reloj lo que dura. */}
          <div className="hero-datos">
            {item.rating !== null && item.rating > 0 && (
              <span
                className="hero-nota"
                aria-label={`Valoración ${formatearNota(item.rating)} sobre 10`}
              >
                <Star aria-hidden="true" fill="currentColor" />
                {formatearNota(item.rating)}
                <span className="hero-nota-de" aria-hidden="true">
                  /10
                </span>
              </span>
            )}
            {duracion && (
              <span>
                <Clock aria-hidden="true" />
                {duracion}
              </span>
            )}
            {generos && <span>{generos}</span>}
          </div>

          {item.overview && <p className="hero-sinopsis">{item.overview}</p>}

          {/* Una acción grande y blanca —ver— y las demás juntas en una
            píldora de cristal, solo con icono: el ojo va primero al botón que
            importa. Cada icono lleva nombre para el lector de pantalla y para
            el ratón (`title`). */}
          <div className="hero-acciones">
            <Link href={ficha} className="primary" data-nav="button">
              <Play aria-hidden="true" fill="currentColor" />
              Ver ahora
            </Link>
            {/* «Más info» con palabra: es la segunda acción que más se usa,
              y un icono solo obliga a adivinar. */}
            <Link
              href={ficha}
              className="hero-mas-info"
              data-nav="button"
              aria-label={`Más información sobre «${item.title}»`}
            >
              <Info aria-hidden="true" />
              Más info
            </Link>
            <div className="hero-grupo" role="group" aria-label="Más acciones">
              <BotonMiLista clave={claveCatalogo(item)} titulo={item.title} />
              {/* El tráiler abre YouTube en otra pestaña: en la tele eso es
                salir de la app sin forma de volver con el mando. Allí no se
                ofrece (`.fuera-de-la-app` se oculta con `data-pantalla="tv"`). */}
              {trailerUrl && (
                <a
                  href={trailerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hero-icono fuera-de-la-app"
                  data-nav="button"
                  aria-label={`Ver el tráiler de «${item.title}» (abre YouTube)`}
                  title="Ver tráiler"
                >
                  <Film aria-hidden="true" />
                </a>
              )}
            </div>

            {pie}
          </div>
        </div>
      </section>
    </>
  );
}
