import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Clapperboard, SearchX, WifiOff } from "lucide-react";
import { CatalogGrid, CatalogRows } from "@/components/catalog/catalog-row";
import { CatalogRowsPersonalizadas } from "@/components/catalog/catalog-rows-personalizadas";
import { Paginador } from "@/components/catalog/paginador";
import { EstadoVacio } from "@/components/catalog/estado-vacio";
import { CatalogSearch } from "@/components/catalog/catalog-search";
import { CatalogFilters, type MediaFilter } from "@/components/catalog/catalog-filters";
import { PortadaBienvenida } from "@/components/catalog/portada-bienvenida";
import { catalogToCard } from "@/lib/media-item";
import { getCatalogo } from "@/lib/catalog/catalog";
import { fetchFiltered, type OrdenCatalogo } from "@/lib/catalog/discover";
import { fetchGenres, fetchLogo, fetchPlataformas, fetchTrailer, isTmdbConfigured } from "@/lib/catalog/tmdb";
import { plataformaValida } from "@/lib/catalog/plataformas";
import { FilaPlataformas } from "@/components/catalog/fila-plataformas";
import { HeroCarrusel } from "@/components/catalog/hero-carrusel";
import type { EstadoCatalogo } from "@/lib/catalog/estado";
import { GENERO_TERROR } from "@/lib/catalog/generos";
import type { CatalogSection } from "@/lib/catalog/types";
import { ANIMACION, SECCIONES, type SeccionCatalogo as IdSeccion } from "@/lib/catalog/secciones";

/** Igual para todos: filtros y página van en la URL. La caché vive en `tmdb.ts` (`cacheLife`). */

/** Lo que la URL trae, ya saneado antes de tocar TMDB. */
export interface Filtro {
  q?: string;
  tipo?: string;
  genero?: string;
  pagina?: string;
  orden?: string;
  plataforma?: string;
}

/**
 * Todo bajo la barra. `searchParams` se espera aquí y no en la raíz, para que el armazón
 * se prerenderice: TMDB lento retrasa las carátulas, no el entrar.
 */
export async function SeccionCatalogo({
  seccion: idSeccion,
  filtro,
}: {
  seccion: IdSeccion;
  filtro: Promise<Filtro>;
}) {
  const seccion = SECCIONES[idSeccion];
  const base = seccion.ruta;
  const {
    q,
    tipo: tipoParam,
    genero: generoParam,
    pagina: paginaParam,
    orden: ordenParam,
    plataforma: plataformaParam,
  } = await filtro;
  const query = q?.trim() ?? "";

  /** Enlaces viejos a series por la URL de películas: se mandan a su sección con los filtros. */
  if (idSeccion === "peliculas" && tipoParam === "tv") {
    const resto = new URLSearchParams(
      Object.entries({ q, genero: generoParam, pagina: paginaParam, orden: ordenParam, plataforma: plataformaParam })
        .filter((par): par is [string, string] => Boolean(par[1])),
    ).toString();
    redirect(resto ? `${SECCIONES.series.ruta}?${resto}` : SECCIONES.series.ruta);
  }

  const tipo: MediaFilter =
    seccion.tipoFijo ?? (tipoParam === "movie" || tipoParam === "tv" ? tipoParam : "todo");
  const anime = idSeccion === "anime";
  const generoId = Number(generoParam);
  const genero = Number.isInteger(generoId) && generoId > 0 ? generoId : null;

  /** «Populares» enseña las filas curadas; cualquier otro orden o filtro, una cuadrícula de discover. */
  const orden: OrdenCatalogo =
    ordenParam === "top" || ordenParam === "recientes" ? ordenParam : "populares";
  /** Netflix, Prime Video… Solo ids de la lista cerrada: ver `plataformas.ts`. */
  const plataforma = plataformaValida(plataformaParam);
  // En Películas y Series el tipo viene dado: no es un filtro.
  const filtrando = (!seccion.tipoFijo && tipo !== "todo") || genero !== null || plataforma !== null;
  const enCuadricula = filtrando || orden !== "populares";

  /** Acotada: viene de la URL y un valor raro dejaría la pantalla vacía. 500 es el tope de TMDB. */
  const pagina = Math.min(Math.max(Number(paginaParam) || 1, 1), 500);

  /** URL de otra página, conservando filtros y orden. */
  const enlacePagina = (n: number) => {
    const p = new URLSearchParams();
    if (!seccion.tipoFijo && tipo !== "todo") p.set("tipo", tipo);
    if (genero) p.set("genero", String(genero));
    if (orden !== "populares") p.set("orden", orden);
    if (plataforma) p.set("plataforma", String(plataforma));
    if (n > 1) p.set("pagina", String(n));
    const cadena = p.toString();
    return cadena ? `${base}?${cadena}` : base;
  };

  /** Con `?q=` se pintan resultados del cliente: las filas y el héroe serían once viajes para nada. */
  const conConsulta = query.length >= 2;

  // Solo lo que se pinta: en cuadrícula sobran las diez filas. Los géneros de los dos tipos
  // siempre: no coinciden y validan el filtro aplicado.
  const [catalogo, generosPeli, generosSerie, plataformas] = await Promise.all([
    enCuadricula || conConsulta ? null : getCatalogo(idSeccion),
    fetchGenres("movie"),
    fetchGenres("tv"),
    conConsulta ? [] : fetchPlataformas(),
  ]);
  const rows: CatalogSection[] = catalogo?.filas ?? [];

  const validos = {
    movie: new Set(generosPeli.map((g) => g.id)),
    tv: new Set(generosSerie.map((g) => g.id)),
  };
  // «Todo» usa los de películas, el conjunto más completo; en Anime, los de series sin Animación.
  const generos = (tipo === "tv" || (anime && tipo === "todo") ? generosSerie : generosPeli).filter(
    (g) => !anime || g.id !== ANIMACION,
  );
  const cuadricula = enCuadricula && !conConsulta
    ? await fetchFiltered(tipo, genero, validos, pagina, orden, plataforma, anime)
    : null;
  const configurado = isTmdbConfigured();

  /** Sin clave, TMDB caído y filtro vacío son tres cosas distintas. Ver `lib/catalog/estado.ts`. */
  const estado: EstadoCatalogo = catalogo
    ? catalogo.estado
    : !configurado
      ? "sin-configurar"
      : cuadricula?.fallo
        ? "no-disponible"
        : "listo";

  /** Sin catálogo, la bienvenida sin controles muertos; «Seguir viendo» y «Mi lista» se quedan. */
  if (estado !== "listo") {
    return (
      <>
        <PortadaBienvenida estado={estado} aviso={<AvisoTecnico estado={estado} />} />
        <div className="screen sin-hueco tv-safe">
          <CatalogRowsPersonalizadas filas={[]} />
        </div>
      </>
    );
  }

  /**
   * Hasta cinco destacados al azar con arte apaisado, nunca de terror (lo ve toda la casa).
   * Solo en modo filas: en cuadrícula empujaría los resultados fuera.
   */
  const candidatos = rows
    .flatMap((fila) => fila.items)
    .filter((item, i, todos) => item.backdrop && !item.generoIds?.includes(GENERO_TERROR) && todos.findIndex((otro) => otro.id === item.id) === i)
    .slice(0, 10);
  // Un sorteo por visita: `connection()` lo deja fuera del armazón que el
  // prefetch parcial prerenderiza, donde Next no admite `Math.random()`.
  await connection();
  // eslint-disable-next-line react-hooks/purity -- RSC: corre una vez por request.
  const sorteo = candidatos.map((item) => ({ item, peso: Math.random() }));
  const elegidos = sorteo.sort((x, y) => x.peso - y.peso).slice(0, 5).map(({ item }) => item);

  /** Tráiler y logo solo para los destacados: en las filas serían dos peticiones por título. */
  const destacados = await Promise.all(
    elegidos.map(async (item) => {
      const [trailerUrl, logoUrl] =
        item.tmdbId != null
          ? await Promise.all([fetchTrailer(item.tmdbId, item.mediaType), fetchLogo(item.tmdbId, item.mediaType)])
          : [null, null];
      return { item, trailerUrl, logoUrl };
    }),
  );

  /** Con una plataforma elegida sigue visible y marcada: tocarla otra vez la quita. */
  const filaPlataformas =
    plataformas.length > 0 ? (
      <FilaPlataformas
        plataformas={plataformas}
        activa={plataforma}
        hrefDe={(id) => {
          const p = new URLSearchParams();
          if (!seccion.tipoFijo && tipo !== "todo") p.set("tipo", tipo);
          if (genero) p.set("genero", String(genero));
          if (orden !== "populares") p.set("orden", orden);
          if (id !== null) p.set("plataforma", String(id));
          const cadena = p.toString();
          return cadena ? `${base}?${cadena}` : base;
        }}
      />
    ) : null;

  /** Las filas curadas, ya en tarjetas (en el servidor: ver `CatalogRows`). */
  const filasTarjetas = rows.map((fila) => ({
    title: fila.title,
    href: fila.href,
    tarjetas: fila.items.map(catalogToCard),
  }));
  /** La primera sube pegada al héroe, apaisada. Solo en modo filas y con héroe. */
  const filaDestacada =
    !cuadricula && !conConsulta && destacados.length > 0 && filasTarjetas.length > 0 ? (
      <CatalogRows filas={filasTarjetas.slice(0, 1)} apaisada />
    ) : null;

  /** El contenido bajo la cabecera: filas curadas o cuadrilla + paginación. */
  const resultados = cuadricula ? (
    cuadricula.items.length > 0 ? (
      <>
        {/* La conversión a tarjeta ocurre AQUÍ, en el servidor, y no dentro de
            `CatalogGrid`, que es de cliente: así cruza la red lo que se pinta y
            no la ficha entera de TMDB. Ver `CatalogRows`. */}
        <CatalogGrid tarjetas={cuadricula.items.map(catalogToCard)} />
        <Paginador pagina={cuadricula.pagina} totalPaginas={cuadricula.totalPaginas} href={enlacePagina} />
      </>
    ) : (
      <EstadoVacio
        Icono={SearchX}
        titulo="No hay títulos con estos filtros"
        detalle={plataforma ? "Prueba con otra plataforma, otro género o con «Todo»." : "Prueba con otro género o con «Todo»."}
        accion={{ href: base, texto: `Ver todo en ${seccion.titulo}` }}
      />
    )
  ) : conConsulta ? null : (
    <CatalogRowsPersonalizadas filas={filasTarjetas} sinPrimera={filaDestacada !== null} />
  );
  const contenido = conConsulta ? null : (
    <>
      {filaPlataformas}
      {resultados}
    </>
  );

  return (
    <CatalogSearch
      initialQuery={query}
      orden={orden}
      cabecera={destacados.length > 0 ? <HeroCarrusel destacados={destacados} /> : null}
      destacada={filaDestacada}
      /* El `<h1>` es la sección: con tres catálogos parecidos, dice en cuál se está. */
      titulo={<h1 className="catalogo-titulo">{seccion.titulo}</h1>}
      filtros={
        <CatalogFilters
          base={base}
          conTipos={!seccion.tipoFijo}
          tipo={tipo}
          genero={genero}
          generos={generos}
          generosValidos={validos}
          orden={orden}
          plataforma={plataforma}
        />
      }
    >
      {contenido}
    </CatalogSearch>
  );
}

/** Pista técnica solo en desarrollo: en producción la ve la familia y va al registro. */
function AvisoTecnico({ estado }: { estado: Exclude<EstadoCatalogo, "listo"> }) {
  if (process.env.NODE_ENV === "production") return null;
  const Icono = estado === "sin-configurar" ? Clapperboard : WifiOff;
  return (
    <p className="catalogo-aviso">
      <Icono aria-hidden="true" />
      <span>
        Solo en desarrollo:{" "}
        {estado === "sin-configurar" ? (
          <>
            falta <code>TMDB_API_KEY</code> (o títulos en <code>src/data/catalog.json</code>).
          </>
        ) : (
          <>TMDB no respondió desde el servidor: mira la consola de <code>next dev</code>.</>
        )}
      </span>
    </p>
  );
}

