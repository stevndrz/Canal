import catalogData from "@/data/catalog.json";
import { fetchCatalogRows, tmdbIdFromCatalogId } from "./discover";
import { fetchSeason, fetchTitle, isTmdbConfigured } from "./tmdb";
import { estadoDelCatalogo, type EstadoCatalogo } from "./estado";
import { SECCIONES, type SeccionCatalogo } from "./secciones";
import type {
  CatalogItem,
  CatalogSection,
  MediaType,
  ResolvedCatalogItem,
  ResolvedEpisode,
} from "./types";

/** Catálogo a mano + TMDB: lo escrito en `catalog.json` manda, TMDB solo rellena huecos. */

const catalog = catalogData as CatalogItem[];

export function findCatalogItem(mediaType: MediaType, id: string): CatalogItem | null {
  const own = catalog.find((item) => item.id === id && item.mediaType === mediaType);
  if (own) return own;

  // Las de TMDB no están en el JSON: se reconstruyen desde `tmdb-550`, o cada tarjeta daría 404.
  const tmdbId = tmdbIdFromCatalogId(id);
  return tmdbId ? { id, mediaType, tmdbId, source: { kind: "embed" } } : null;
}

/** Ficha lista para pintar: JSON por encima, TMDB de relleno. */
export async function resolveItem(item: CatalogItem): Promise<ResolvedCatalogItem> {
  return (await resolverFicha(item)).ficha;
}

/** Dice si se encontró: sin título propio ni respuesta de TMDB, la ficha salía «Sin título». */
export async function resolverFicha(
  item: CatalogItem,
): Promise<{ ficha: ResolvedCatalogItem; encontrada: boolean }> {
  const tmdb = item.tmdbId ? await fetchTitle(item.tmdbId, item.mediaType) : null;
  const encontrada = Boolean(item.title || tmdb?.title);
  return { ficha: combinar(item, tmdb), encontrada };
}

function combinar(
  item: CatalogItem,
  tmdb: Awaited<ReturnType<typeof fetchTitle>>,
): ResolvedCatalogItem {
  return {
    ...item,
    title: item.title ?? tmdb?.title ?? "Sin título",
    poster: item.poster ?? tmdb?.poster ?? null,
    overview: item.overview ?? tmdb?.overview ?? "",
    backdrop: tmdb?.backdrop ?? null,
    year: tmdb?.year ?? null,
    rating: tmdb?.rating ?? null,
    originalLanguage: tmdb?.originalLanguage ?? null,
    seasons: tmdb?.seasons ?? seasonsFromOverrides(item),
    tagline: tmdb?.tagline ?? "",
    duracion: tmdb?.duracion ?? null,
    generos: tmdb?.generos ?? [],
    reparto: tmdb?.reparto ?? [],
    autoria: tmdb?.autoria ?? [],
    imdbId: tmdb?.imdbId ?? null,
    trailerUrl: tmdb?.trailerUrl ?? null,
  };
}

/** Sin TMDB, las temporadas salen de los episodios escritos a mano. */
function seasonsFromOverrides(item: CatalogItem): number[] {
  const seasons = new Set((item.episodes ?? []).map((episode) => episode.season));
  return Array.from(seasons).sort((a, b) => a - b);
}

export async function resolveCatalog(): Promise<ResolvedCatalogItem[]> {
  // En paralelo: son pocas fichas y TMDB ya viene cacheada un día.
  return Promise.all(catalog.map(resolveItem));
}

/** Agrupa por `collection` conservando el orden de aparición en el JSON. */
function groupByCollection(items: ResolvedCatalogItem[]): CatalogSection[] {
  const groups = new Map<string, ResolvedCatalogItem[]>();
  for (const item of items) {
    const key = item.collection?.trim() || "Destacados";
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return Array.from(groups, ([title, groupItems]) => ({ title, items: groupItems }));
}

/** Lo escrito a mano arriba y TMDB debajo. `/peliculas` usa `getCatalogo`, que además dice por qué está vacío. */
export async function getCatalogSections(): Promise<CatalogSection[]> {
  return (await getCatalogo()).filas;
}

/** La pista va al registro, una vez por proceso: en pantalla no le servía a la familia. */
let sinClaveAvisado = false;
function avisarSinClave() {
  if (sinClaveAvisado) return;
  sinClaveAvisado = true;
  console.error("❌ Cine y series sin catálogo: falta TMDB_API_KEY (o títulos en src/data/catalog.json).");
}

export interface Catalogo {
  filas: CatalogSection[];
  estado: EstadoCatalogo;
}

/** Filas y estado; una lista vacía no bastaba para decir por qué. Ver `estado.ts`. */
export async function getCatalogo(seccion?: SeccionCatalogo): Promise<Catalogo> {
  const configurado = isTmdbConfigured();
  const [todas, rows] = await Promise.all([resolveCatalog(), fetchCatalogRows(seccion)]);
  // Lo escrito a mano va a la sección de su tipo; Anime no tiene marca propia
  // en `catalog.json`, así que ahí solo sale lo de TMDB.
  const tipo = seccion ? SECCIONES[seccion].tipoFijo : undefined;
  const own = tipo === undefined ? todas : todas.filter((item) => item.mediaType === tipo);
  const estado = estadoDelCatalogo({
    configurado,
    filasConTitulos: rows.length,
    propias: own.length,
  });

  if (estado === "sin-configurar") avisarSinClave();

  return { filas: [...groupByCollection(own), ...rows], estado };
}

/** TMDB pone la estructura; el JSON puede sobrescribir cualquier episodio suelto. */
export async function resolveSeason(item: CatalogItem, season: number): Promise<ResolvedEpisode[]> {
  const overrides = new Map(
    (item.episodes ?? [])
      .filter((episode) => episode.season === season)
      .map((episode) => [episode.episode, episode])
  );

  const fromTmdb = item.tmdbId ? await fetchSeason(item.tmdbId, season) : null;

  if (fromTmdb) {
    return fromTmdb.map((episode) => {
      const override = overrides.get(episode.episode);
      return {
        season,
        episode: episode.episode,
        title: override?.title ?? episode.title ?? `Episodio ${episode.episode}`,
        overview: override?.overview ?? episode.overview,
        still: episode.still,
        source: override?.source ?? item.source,
      };
    });
  }

  // Sin TMDB solo se listan los episodios escritos a mano.
  return Array.from(overrides.values())
    .sort((a, b) => a.episode - b.episode)
    .map((episode) => ({
      season,
      episode: episode.episode,
      title: episode.title ?? `Episodio ${episode.episode}`,
      overview: episode.overview ?? "",
      still: null,
      source: episode.source ?? item.source,
    }));
}
