import type { Channel } from "@/lib/types";
import { normalizeChannelName } from "@/lib/text";
import { claveDeCanalEstable, idsEnOrden } from "@/lib/claves-canal";
import { publicConfig } from "@/lib/config";
import { NOMBRE_DE_REGION, REGIONES } from "@/lib/origenes";
import { apartarCaidos, type IndiceSecciones } from "@/lib/secciones-canales";

/**
 * Siguiente/anterior sin dar la vuelta: ↑↑ desde Canal 7 acababa en el último de 4.816.
 * En un extremo, `null`; `ampliarTramo` decide si sigue otra sección.
 */
export function stepChannel(list: Channel[], currentId: number, delta: number): Channel | null {
  if (list.length === 0) return null;
  const index = list.findIndex((channel) => channel.id === currentId);
  if (index === -1) return list[0];
  return list[index + delta] ?? null;
}

/* ── Contexto de zapeo ──────────────────────────────────────────────────── */

/** Un trozo de lo que recorren ↑/↓: una sección o los resultados de una búsqueda. */
export interface SeccionZapeo {
  clave: string;
  titulo: string;
  canales: Channel[];
}

/** Por posición y no por canales: al llegar la lista completa los objetos cambian, la cadena no. */
export interface TramoZapeo {
  desde: number;
  hasta: number;
}

/** Los canales del tramo, en orden y sin repetir (un favorito sale una vez). */
export function canalesDelTramo(secciones: readonly SeccionZapeo[], tramo: TramoZapeo): Channel[] {
  const vistos = new Set<number>();
  const lista: Channel[] = [];
  for (let i = Math.max(0, tramo.desde); i <= tramo.hasta && i < secciones.length; i++) {
    for (const canal of secciones[i].canales) {
      if (vistos.has(canal.id)) continue;
      vistos.add(canal.id);
      lista.push(canal);
    }
  }
  return lista;
}

/** La primera sección que lo trae: casa y favoritos caen en «Mis canales y Guatemala». */
export function tramoDeCanal(secciones: readonly SeccionZapeo[], canalId: number): TramoZapeo | null {
  const indice = secciones.findIndex((seccion) => seccion.canales.some((canal) => canal.id === canalId));
  return indice === -1 ? null : { desde: indice, hasta: indice };
}

/** En un extremo suma la sección vecina (saltando vacías). Mismo objeto si no cambia, para no repintar. */
export function ampliarTramo(
  secciones: readonly SeccionZapeo[],
  tramo: TramoZapeo,
  canalId: number,
): TramoZapeo {
  const lista = canalesDelTramo(secciones, tramo);
  if (lista.length === 0) return tramo;
  let { desde, hasta } = tramo;
  if (lista[lista.length - 1].id === canalId) {
    let siguiente = hasta + 1;
    while (siguiente < secciones.length && secciones[siguiente].canales.length === 0) siguiente++;
    if (siguiente < secciones.length) hasta = siguiente;
  }
  if (lista[0].id === canalId) {
    let anterior = desde - 1;
    while (anterior >= 0 && secciones[anterior].canales.length === 0) anterior--;
    if (anterior >= 0) desde = anterior;
  }
  return desde === tramo.desde && hasta === tramo.hasta ? tramo : { desde, hasta };
}

/** Se deriva aquí: venía calculado del servidor 7.822 veces. */
export function channelMark(channel: Channel) {
  return channel.name.substring(0, 2).toUpperCase();
}

/** Por nombre normalizado: aguanta que la lista cambie; los ausentes no salen. */
export function canalesDeCasa(channels: Channel[]): Channel[] {
  if (channels.length === 0) return [];
  const porNombre = new Map(channels.map((canal) => [normalizeChannelName(canal.name), canal]));
  return publicConfig.canalesDeCasa
    .map((nombre) => porNombre.get(normalizeChannelName(nombre)))
    .filter((canal): canal is Channel => Boolean(canal));
}

/** Nombre además del id: el id es la posición y apunta a otro canal si la lista cambia. */
export interface UltimoCanal {
  id: number;
  nombre: string;
  /** Clave estable (`claves-canal.ts`); falta en lo guardado antes de existir. */
  clave?: string;
}

/** Con qué canal abre: el último visto (si sigue siendo el mismo), el configurado, la casa o el primero. */
export function canalDeArranque(
  channels: Channel[],
  ultimo?: UltimoCanal | null,
): number | null {
  if (channels.length === 0) return null;

  // Ya no está en la lista: se cae a lo de siempre en vez de abrir en un
  // canal cualquiera que hoy ocupe esa posición.
  const guardado = buscarUltimo(channels, ultimo);
  if (guardado !== null) return guardado;

  const buscado = normalizeChannelName(publicConfig.canalInicial);
  const preferido = channels.find((canal) => normalizeChannelName(canal.name) === buscado);
  if (preferido) return preferido.id;

  return (canalesDeCasa(channels)[0] ?? channels[0]).id;
}

/** El guardado si está en ESTA lista: con el recorte puede faltar y no hay que dar el arranque por hecho. */
export function buscarUltimo(channels: readonly Channel[], ultimo?: UltimoCanal | null): number | null {
  if (!ultimo?.nombre || channels.length === 0) return null;
  const esperado = normalizeChannelName(ultimo.nombre);
  // Primero donde estaba, sin recorrer 7.822; los ids son posiciones en la lista completa.
  const enSuSitio = channels[ultimo.id - 1];
  const mismo = enSuSitio
    ? ultimo.clave
      ? claveDeCanalEstable(enSuSitio) === ultimo.clave
      : normalizeChannelName(enSuSitio.name) === esperado
    : false;
  if (enSuSitio && enSuSitio.id === ultimo.id && mismo) {
    return enSuSitio.id;
  }
  // Se movió de sitio (o la lista es el recorte). Por clave si la hay: el
  // nombre solo confunde el Canal 3 de Guatemala con el de Argentina.
  if (ultimo.clave) {
    const porClave = idsEnOrden([ultimo.clave], channels)[0];
    if (porClave !== undefined) return porClave;
  }
  const movido = channels.find((canal) => normalizeChannelName(canal.name) === esperado);
  return movido ? movido.id : null;
}

/**
 * La cadena que se zapea: «Mis canales y Guatemala» y luego cada región, de cerca a lejos.
 * Siempre las nueve, aunque vengan vacías: `TramoZapeo` las señala por posición.
 */
export function cadenaDeZapeo(
  indice: IndiceSecciones,
  misCanales: readonly Channel[],
  caidos: ReadonlySet<number>,
): SeccionZapeo[] {
  const primera: SeccionZapeo = {
    clave: "mios",
    titulo: "Mis canales y Guatemala",
    canales: apartarCaidos([...misCanales, ...(indice.porRegion.get("guatemala") ?? [])], caidos),
  };
  const resto = REGIONES.filter((region) => region !== "guatemala").map(
    (region): SeccionZapeo => ({
      clave: region,
      titulo: NOMBRE_DE_REGION[region],
      canales: apartarCaidos(indice.porRegion.get(region) ?? [], caidos),
    }),
  );
  return [primera, ...resto];
}
