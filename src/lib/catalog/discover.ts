import { fetchList, fetchPagina, fetchRecommendations, searchTitles, type TmdbListEntry } from "./tmdb";
import { recienLlegadas } from "./vimeus";
import { consultaDePlataforma } from "./plataformas";
import { GENEROS_FUERA_DE_FILAS_DE_SERIES } from "./generos";
import { ANIMACION, IDIOMA_ANIME, SECCIONES, rutaDeTipo, type SeccionCatalogo } from "./secciones";
import type { CatalogSection, MediaType, ResolvedCatalogItem } from "./types";

/**
 * Filas de TMDB, lo grande primero: con las de español delante solo salían producciones
 * con pocos votos. El audio se pide igual (`language=es-MX`).
 */

/** Géneros de TMDB usados abajo (los nombres los devuelve la API en español). */
const GENRE = {
  familia: 10751,
  accion: 28,
  comedia: 35,
  terror: 27,
  animacion: ANIMACION,
  // Los de series tienen ids propios: TMDB no comparte la lista con películas.
  drama: 18,
  crimen: 80,
  accionAventuraTv: 10759,
  cienciaFiccionFantasiaTv: 10765,
  infantilTv: 10762,
} as const;

/** Criterio de orden del catálogo, elegible desde la interfaz. */
export type OrdenCatalogo = "populares" | "top" | "recientes";

interface RowSpec {
  title: string;
  path: string;
  /** Tipo que se asume cuando la respuesta no trae `media_type` (discover). */
  mediaType: MediaType;
  /** Id de género de la fila, para armar el enlace a su cuadrilla completa. */
  generoId?: number;
  /** Para `/trending`, que no acepta `without_genres`: se filtra por `genre_ids` al llegar. */
  sinGeneros?: readonly number[];
  /** De qué sección es la fila: decide a dónde lleva su título. */
  seccion?: SeccionCatalogo;
}

/** Sin noticias ni entrevistas en las filas de series. */
const SIN_ENTREVISTAS = `without_genres=${GENEROS_FUERA_DE_FILAS_DE_SERIES.join(",")}`;

/** Solo títulos con cierto respaldo de votos: evita rellenar con lo irrelevante. */
const MOVIE_BASE = "sort_by=popularity.desc&vote_count.gte=200&include_adult=false";
const TV_BASE = "sort_by=popularity.desc&vote_count.gte=100&include_adult=false";
/** El cine hispano tiene menos votos que el de Hollywood; si no, sale casi vacío. */
const ES_MOVIE_BASE = "sort_by=popularity.desc&vote_count.gte=50&include_adult=false";
const ES_TV_BASE = "sort_by=popularity.desc&vote_count.gte=20&include_adult=false";

/** «Recientes» con piso de votos: por fecha pura salen títulos sin estrenar y sin datos. */
const ORDEN_BASES: Record<OrdenCatalogo, { movie: string; tv: string }> = {
  populares: { movie: MOVIE_BASE, tv: TV_BASE },
  top: {
    movie: "sort_by=vote_average.desc&vote_count.gte=400&include_adult=false",
    tv: "sort_by=vote_average.desc&vote_count.gte=200&include_adult=false",
  },
  recientes: {
    movie: "sort_by=primary_release_date.desc&vote_count.gte=60&include_adult=false",
    tv: "sort_by=first_air_date.desc&vote_count.gte=25&include_adult=false",
  },
};

/** Las filas de Inicio, mezcladas; cada sección tiene las suyas abajo. */
const CATALOG_ROWS: RowSpec[] = [
  // Lo primero que se ve: lo más taquillero y comentado del mundo esta semana.
  {
    title: "Tendencias de la semana",
    path: "/trending/all/week",
    mediaType: "movie",
    sinGeneros: GENEROS_FUERA_DE_FILAS_DE_SERIES,
  },
  { title: "Películas populares", path: `/discover/movie?${MOVIE_BASE}`, mediaType: "movie" },
  // Sin noticias ni late shows: la fila empezaba con «The Tonight Show».
  { title: "Series populares", path: `/discover/tv?${TV_BASE}&${SIN_ENTREVISTAS}`, mediaType: "tv" },
  {
    title: "Para toda la familia",
    path: `/discover/movie?with_genres=${GENRE.familia}&${MOVIE_BASE}`,
    mediaType: "movie",
    generoId: GENRE.familia,
  },
  {
    title: "Acción",
    path: `/discover/movie?with_genres=${GENRE.accion}&${MOVIE_BASE}`,
    mediaType: "movie",
    generoId: GENRE.accion,
  },
  {
    title: "Comedia",
    path: `/discover/movie?with_genres=${GENRE.comedia}&${MOVIE_BASE}`,
    mediaType: "movie",
    generoId: GENRE.comedia,
  },
  {
    title: "Animación",
    path: `/discover/movie?with_genres=${GENRE.animacion}&${MOVIE_BASE}`,
    mediaType: "movie",
    generoId: GENRE.animacion,
  },
  {
    title: "Terror",
    path: `/discover/movie?with_genres=${GENRE.terror}&${MOVIE_BASE}`,
    mediaType: "movie",
    generoId: GENRE.terror,
  },
  // Al final: garantía de audio en español, no escaparate principal.
  {
    title: "Películas en español",
    path: `/discover/movie?with_original_language=es&${ES_MOVIE_BASE}`,
    mediaType: "movie",
  },
  {
    title: "Series en español",
    path: `/discover/tv?with_original_language=es&${ES_TV_BASE}&${SIN_ENTREVISTAS}`,
    mediaType: "tv",
  },
];

/** Mejor valoradas: el mismo criterio que la píldora «Mejor valoradas». */
const TOP = ORDEN_BASES.top;

const FILAS_PELICULAS: RowSpec[] = [
  { title: "Tendencias de la semana", path: "/trending/movie/week", mediaType: "movie" },
  { title: "Populares", path: `/discover/movie?${MOVIE_BASE}`, mediaType: "movie" },
  { title: "Mejor valoradas", path: `/discover/movie?${TOP.movie}`, mediaType: "movie" },
  ...CATALOG_ROWS.filter((fila) => fila.generoId && fila.mediaType === "movie"),
  {
    title: "En español",
    path: `/discover/movie?with_original_language=es&${ES_MOVIE_BASE}`,
    mediaType: "movie",
  },
];

/** Una fila de series por género, sin noticias ni late shows. */
function filaDeSeries(title: string, generoId: number): RowSpec {
  return {
    title,
    path: `/discover/tv?with_genres=${generoId}&${TV_BASE}&${SIN_ENTREVISTAS}`,
    mediaType: "tv",
    generoId,
  };
}

const FILAS_SERIES: RowSpec[] = [
  {
    title: "Tendencias de la semana",
    path: "/trending/tv/week",
    mediaType: "tv",
    sinGeneros: GENEROS_FUERA_DE_FILAS_DE_SERIES,
  },
  { title: "Populares", path: `/discover/tv?${TV_BASE}&${SIN_ENTREVISTAS}`, mediaType: "tv" },
  { title: "Mejor valoradas", path: `/discover/tv?${TOP.tv}&${SIN_ENTREVISTAS}`, mediaType: "tv" },
  filaDeSeries("Drama", GENRE.drama),
  filaDeSeries("Comedia", GENRE.comedia),
  filaDeSeries("Crimen", GENRE.crimen),
  filaDeSeries("Ciencia ficción y fantasía", GENRE.cienciaFiccionFantasiaTv),
  filaDeSeries("Infantiles", GENRE.infantilTv),
  {
    title: "En español",
    path: `/discover/tv?with_original_language=es&${ES_TV_BASE}&${SIN_ENTREVISTAS}`,
    mediaType: "tv",
  },
];

/** Animación japonesa (ver `secciones.ts`), con géneros extra opcionales. */
function soloAnime(...generos: number[]): string {
  return `with_genres=${[ANIMACION, ...generos].join(",")}&with_original_language=${IDIOMA_ANIME}`;
}

/** Anime con pisos de votos más bajos: en TMDB tiene menos votos y las filas salían cortas. */
const ANIME_TV = "sort_by=popularity.desc&vote_count.gte=30&include_adult=false";
const FILAS_ANIME: RowSpec[] = ([
  { title: "Anime popular", path: `/discover/tv?${soloAnime()}&${ANIME_TV}`, mediaType: "tv" },
  {
    title: "En emisión",
    // `with_status=0`: «Returning Series», las que siguen sacando capítulos.
    path: `/discover/tv?${soloAnime()}&with_status=0&${ANIME_TV}`,
    mediaType: "tv",
  },
  {
    title: "Mejor valorado",
    path: `/discover/tv?${soloAnime()}&sort_by=vote_average.desc&vote_count.gte=300&include_adult=false`,
    mediaType: "tv",
  },
  {
    title: "Películas de anime",
    path: `/discover/movie?${soloAnime()}&sort_by=popularity.desc&vote_count.gte=100&include_adult=false`,
    mediaType: "movie",
  },
  {
    title: "Acción y aventura",
    path: `/discover/tv?${soloAnime(GENRE.accionAventuraTv)}&${ANIME_TV}`,
    mediaType: "tv",
    generoId: GENRE.accionAventuraTv,
  },
  {
    title: "Comedia",
    path: `/discover/tv?${soloAnime(GENRE.comedia)}&${ANIME_TV}`,
    mediaType: "tv",
    generoId: GENRE.comedia,
  },
  {
    title: "Fantasía y ciencia ficción",
    path: `/discover/tv?${soloAnime(GENRE.cienciaFiccionFantasiaTv)}&${ANIME_TV}`,
    mediaType: "tv",
    generoId: GENRE.cienciaFiccionFantasiaTv,
  },
] satisfies RowSpec[]).map((fila) => ({ ...fila, seccion: "anime" as const }));

const FILAS_POR_SECCION: Record<SeccionCatalogo, RowSpec[]> = {
  peliculas: FILAS_PELICULAS,
  series: FILAS_SERIES,
  anime: FILAS_ANIME,
};

/** La cuadrícula de su género en su sección; en Anime conserva el tipo. */
export function enlaceDeFila(fila: Pick<RowSpec, "mediaType" | "generoId" | "seccion">): string {
  const params = new URLSearchParams();
  const ruta = fila.seccion === "anime" ? SECCIONES.anime.ruta : rutaDeTipo(fila.mediaType);
  if (fila.seccion === "anime") params.set("tipo", fila.mediaType);
  if (fila.generoId) params.set("genero", String(fila.generoId));
  const cadena = params.toString();
  return cadena ? `${ruta}?${cadena}` : ruta;
}

/** Prefijo para no chocar con los ids escritos a mano en `catalog.json`. */
const TMDB_ID_PREFIX = "tmdb-";

function toCatalogId(tmdbId: number): string {
  return `${TMDB_ID_PREFIX}${tmdbId}`;
}

/** El tmdbId escondido en un id de catálogo, o null si no es uno de TMDB. */
export function tmdbIdFromCatalogId(id: string): number | null {
  if (!id.startsWith(TMDB_ID_PREFIX)) return null;
  const value = Number(id.slice(TMDB_ID_PREFIX.length));
  return Number.isInteger(value) && value > 0 ? value : null;
}

function toCatalogItem(entry: TmdbListEntry): ResolvedCatalogItem {
  return {
    id: toCatalogId(entry.tmdbId),
    mediaType: entry.mediaType,
    tmdbId: entry.tmdbId,
    title: entry.title,
    poster: entry.poster,
    overview: entry.overview,
    backdrop: entry.backdrop,
    year: entry.year,
    rating: entry.rating,
    originalLanguage: entry.originalLanguage,
    source: { kind: "embed" },
    // Las temporadas solo hacen falta en la ficha, y allí se piden aparte con
    // fetchTitle(). Pedirlas aquí costaría una petición por serie.
    seasons: [],
    // Solo lo de la tarjeta: reparto, géneros y duración al abrir la ficha.
    tagline: "",
    duracion: null,
    generos: [],
    reparto: [],
    autoria: [],
    // Igual que arriba: se piden aparte, y solo para el único título que los
    // necesita en cada caso (la ficha, o el héroe elegido). Ver `types.ts`.
    imdbId: null,
    trailerUrl: null,
    generoIds: entry.generoIds,
  };
}

/** En paralelo, cacheadas un día; las vacías se descartan en vez de dejar un título sin nada. */
export async function fetchCatalogRows(seccion?: SeccionCatalogo): Promise<CatalogSection[]> {
  const filas = seccion ? FILAS_POR_SECCION[seccion] : CATALOG_ROWS;
  const [rows, latino] = await Promise.all([
    Promise.all(
      filas.map(async (row) => ({
        title: row.title,
        // Enlace a la cuadrilla completa del género/tipo de la fila: los títulos
        // de las filas son clicables y llevan a «todas las de Acción», etc.
        href: enlaceDeFila(row),
        items: sinGeneros(await fetchList(row.path, row.mediaType), row.sinGeneros).map(toCatalogItem),
      }))
    ),
    filaEnLatino(seccion),
  ]);
  const llenas: CatalogSection[] = rows.filter((row) => row.items.length > 0);
  // Segunda, tras Tendencias: lo nuevo en latino es lo más buscado en casa.
  if (latino.items.length > 0) llenas.splice(Math.min(1, llenas.length), 0, latino);
  return llenas;
}

/** Lo último que añadió Vimeus. Sin `VIMEUS_API_KEY` sale vacía y no se pinta. */
async function filaEnLatino(seccion?: SeccionCatalogo): Promise<CatalogSection> {
  const tipo = seccion === "series" ? "series" : seccion === "anime" ? "animes" : "movies";
  const titulo = seccion === "series" ? "Series recién llegadas en latino" : seccion === "anime" ? "Anime recién llegado en latino" : "Recién llegadas en latino";
  const entradas = await recienLlegadas(tipo).catch(() => []);
  return { title: titulo, items: entradas.map(toCatalogItem) };
}

/** Quita de una lista los títulos de ciertos géneros (ver `RowSpec.sinGeneros`). */
function sinGeneros(entradas: TmdbListEntry[], fuera?: readonly number[]): TmdbListEntry[] {
  if (!fuera?.length) return entradas;
  return entradas.filter((entrada) => !entrada.generoIds.some((id) => fuera.includes(id)));
}

/** Con "todo", películas y series intercaladas por popularidad, no unas tras otras. */
export interface PaginaCatalogo {
  items: ResolvedCatalogItem[];
  pagina: number;
  totalPaginas: number;
  /** TMDB no contestó: no es «nada con esos filtros». Ver `estado.ts`. */
  fallo: boolean;
}

export async function fetchFiltered(
  tipo: "todo" | "movie" | "tv",
  generoId: number | null,
  /** Ids válidos en cada tipo; los conjuntos de TMDB no coinciden. */
  generosValidos?: { movie: Set<number>; tv: Set<number> },
  /** Cada página se pide al visitarla y no se guarda: son cientos de miles de fichas. */
  pagina = 1,
  /** Criterio de orden; por defecto el de siempre, popularidad. */
  orden: OrdenCatalogo = "populares",
  /** Id de TMDB de una plataforma (Netflix = 8…), o `null`. Ver `plataformas.ts`. */
  plataforma: number | null = null,
  /** Solo animación japonesa: la sección Anime. Ver `secciones.ts`. */
  anime = false
): Promise<PaginaCatalogo> {
  /** El género solo al tipo donde existe: si no, TMDB devuelve cero sin explicación. */
  const generoPara = (mediaType: MediaType) => {
    // Sin género elegido, las series sin noticias ni late shows; con uno, se respeta.
    if (generoId && generosValidos && !generosValidos[mediaType].has(generoId)) return null;
    // En Anime el género se suma a Animación (coma = «y» en TMDB), nunca la
    // sustituye: «Comedia» ahí es comedia de anime, no cualquier comedia.
    if (anime) return `&${generoId ? soloAnime(generoId) : soloAnime()}`;
    if (!generoId) return mediaType === "tv" ? `&${SIN_ENTREVISTAS}` : "";
    return `&with_genres=${generoId}`;
  };

  const pedir = async (mediaType: MediaType, base: string) => {
    const genero = generoPara(mediaType);
    if (genero === null) return { entradas: [], totalPaginas: 0, fallo: false };
    return fetchPagina(
      `/discover/${mediaType}?${base}${genero}${consultaDePlataforma(plataforma)}&page=${pagina}`,
      mediaType,
    );
  };

  if (tipo === "movie") {
    const { entradas, totalPaginas, fallo } = await pedir("movie", ORDEN_BASES[orden].movie);
    return { items: entradas.map(toCatalogItem), pagina, totalPaginas, fallo };
  }
  if (tipo === "tv") {
    const { entradas, totalPaginas, fallo } = await pedir("tv", ORDEN_BASES[orden].tv);
    return { items: entradas.map(toCatalogItem), pagina, totalPaginas, fallo };
  }

  const [pelis, series] = await Promise.all([
    pedir("movie", ORDEN_BASES[orden].movie),
    pedir("tv", ORDEN_BASES[orden].tv),
  ]);

  // Intercalado uno a uno: ambas listas ya vienen ordenadas por popularidad.
  const mezclado: ResolvedCatalogItem[] = [];
  for (let i = 0; i < Math.max(pelis.entradas.length, series.entradas.length); i++) {
    if (pelis.entradas[i]) mezclado.push(toCatalogItem(pelis.entradas[i]));
    if (series.entradas[i]) mezclado.push(toCatalogItem(series.entradas[i]));
  }
  // Con las dos mezcladas, se puede pasar de página mientras a alguna le
  // queden: la otra simplemente aporta menos fichas en las últimas.
  return {
    items: mezclado,
    pagina,
    totalPaginas: Math.max(pelis.totalPaginas, series.totalPaginas),
    // Solo es un fallo si no contestó NINGUNA de las dos: con una sola, se
    // enseña lo que llegó.
    fallo: pelis.fallo && series.fallo,
  };
}

/**
 * Resultados de búsqueda, ya listos para pintar como cualquier otra ficha.
 * `null` si TMDB no contestó; ver `searchTitles`.
 */
export async function searchCatalog(query: string): Promise<ResolvedCatalogItem[] | null> {
  const entradas = await searchTitles(query);
  return entradas ? entradas.map(toCatalogItem) : null;
}

/** Reusa `toCatalogItem` para no duplicar qué hace falta para una tarjeta. */
export async function fetchSimilar(mediaType: MediaType, tmdbId: number): Promise<ResolvedCatalogItem[]> {
  return (await fetchRecommendations(mediaType, tmdbId)).map(toCatalogItem);
}
