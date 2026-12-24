import type { Channel } from "@/lib/types";
import type { ResolvedCatalogItem } from "@/lib/catalog/types";
import { channelMark } from "@/lib/channels";
import { claveDeTitulo, porcentaje, valeLaPena, type MemoriaProgreso } from "@/lib/progreso";
import { resumen, type EnCurso } from "@/lib/continuar";
import type { MiLista } from "@/lib/mi-lista";

/** Lo mínimo de una tarjeta: canales y fichas se traducen aquí y cada subsistema conserva su tipo. */
export interface CardItem {
  /** Estable dentro de un riel; es la `key` de React. */
  key: string;
  title: string;
  /** Arte apaisado 16:9, el modo por defecto de la tarjeta. */
  backdrop: string | null;
  /** Póster 2:3, para el modo `is-poster`. */
  poster: string | null;
  /** Línea inferior izquierda: categoría, año, lo que identifique la ficha. */
  meta: string;
  /** Línea inferior derecha: duración, nota, número de canal. */
  metaRight?: string;
  /** 0-100. Pinta la barra de progreso sobre el arte. */
  progress?: number;
  /** Monograma de respaldo cuando no hay ninguna imagen. */
  mark?: string;
  /** Está en «Mi lista» de este aparato. Ver `conEnLista`. */
  enLista?: boolean;
}

/** Sin sinopsis: nadie la leía y viajaba en los 200 títulos. Si no se pinta, no se manda. */

/** Sin distintivo «EN VIVO»: aquí todos los canales lo están. */
export function channelToCard(channel: Channel): CardItem {
  return {
    key: `canal-${channel.id}`,
    title: channel.name,
    // Los canales no traen arte apaisado: el logo hace de las dos cosas y el
    // CSS lo encaja centrado. Si tampoco hay logo queda el monograma.
    backdrop: channel.logoUrl || null,
    poster: channel.logoUrl || null,
    meta: channel.currentProgram || channel.category,
    metaRight: channel.number,
    mark: channelMark(channel),
  };
}

/**
 * Con la barra de progreso: la clave de la tarjeta y la del progreso son la misma cadena.
 * En el navegador, porque el progreso es del aparato. La serie no hereda la barra del episodio.
 */
export function conProgreso(item: CardItem, memoria: MemoriaProgreso): CardItem {
  const marca = memoria[item.key];
  if (!marca || !valeLaPena(marca)) return item;
  return { ...item, progress: porcentaje(marca) };
}

/** Con el `mediaType` delante: película y serie pueden compartir `tmdbId`. */
export function claveCatalogo(item: Pick<ResolvedCatalogItem, "mediaType" | "id">): string {
  return `${item.mediaType}-${item.id}`;
}

/** Una ficha del catálogo vista como tarjeta. */
export function catalogToCard(item: ResolvedCatalogItem): CardItem {
  return {
    key: claveCatalogo(item),
    title: item.title,
    backdrop: item.backdrop ?? item.poster ?? null,
    poster: item.poster ?? item.backdrop ?? null,
    meta: item.mediaType === "tv" ? "Serie" : "Película",
    metaRight: item.year ? String(item.year) : undefined,
    mark: item.title.slice(0, 2).toUpperCase(),
  };
}

/** El MISMO objeto si no cambia, para no invalidar el `memo` de todo el riel. */
export function conEnLista(item: CardItem, ids: Pick<MiLista, "has">): CardItem {
  const marcado = ids.has(item.key);
  if (Boolean(item.enLista) === marcado) return item;
  return { ...item, enLista: marcado };
}

/** Todo lo guardado, lo último primero y sin pedir nada a TMDB. Si hoy viene en una fila, manda esa tarjeta. */
export function enMiLista(filas: { tarjetas: CardItem[] }[], lista: MiLista): CardItem[] {
  const deHoy = new Map(filas.flatMap((fila) => fila.tarjetas).map((tarjeta) => [tarjeta.key, tarjeta]));
  return [...lista]
    .reverse()
    .flatMap(([clave, guardada]) => deHoy.get(clave) ?? guardada ?? [])
    .map((tarjeta) => conEnLista(tarjeta, lista));
}

/** Para «Seguir viendo», con la carátula guardada en la entrada y «T1 E4» en vez del año. */
export function enCursoACard(entrada: EnCurso, memoria: MemoriaProgreso): CardItem {
  /** Barra por la clave del episodio; casi siempre no hay (iframe) y va sin barra antes que inventarla. */
  const clave = claveDeTitulo(entrada.clave, entrada.temporada, entrada.episodio);
  const marca = memoria[clave];

  return {
    key: entrada.clave,
    title: entrada.titulo,
    backdrop: entrada.backdrop ?? entrada.poster,
    poster: entrada.poster ?? entrada.backdrop,
    meta: resumen(entrada),
    mark: entrada.titulo.slice(0, 2).toUpperCase(),
    progress: marca && valeLaPena(marca) ? porcentaje(marca) : undefined,
  };
}
