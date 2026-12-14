import type { Channel } from "@/lib/types";
import { paisDe } from "@/lib/origenes";
import { normalizeChannelName } from "@/lib/text";

/**
 * Clave estable para lo guardado de un canal: nombre normalizado + país (`canal7.gt`). El `id`
 * es la posición y se corre si la lista cambia. Siete colisiones conocidas; se aceptan.
 */
export function claveDeCanalEstable(canal: Channel): string {
  return `${normalizeChannelName(canal.name)}.${paisDe(canal)}`;
}

/** Clave → ids de los canales que la llevan, en el orden de la lista. */
export type IndiceDeClaves = Map<string, number[]>;

/** Un índice por array, en `WeakMap`: normalizar 7.822 nombres cuesta y el recorte y la lista no se pisan. */
const INDICES = new WeakMap<readonly Channel[], { porClave: IndiceDeClaves; porId: Map<number, string> }>();

function indice(channels: readonly Channel[]) {
  let guardado = INDICES.get(channels);
  if (!guardado) {
    const porClave: IndiceDeClaves = new Map();
    const porId = new Map<number, string>();
    for (const canal of channels) {
      const clave = claveDeCanalEstable(canal);
      porId.set(canal.id, clave);
      const ids = porClave.get(clave);
      if (ids) ids.push(canal.id);
      else porClave.set(clave, [canal.id]);
    }
    guardado = { porClave, porId };
    INDICES.set(channels, guardado);
  }
  return guardado;
}

/** La clave estable del canal con ese `id` en ESTA lista, o `null`. */
export function claveDeId(channels: readonly Channel[], id: number): string | null {
  return indice(channels).porId.get(id) ?? null;
}

/** Los ids de ESTA lista que corresponden a un conjunto de claves. */
export function idsDeClaves(claves: Iterable<string>, channels: readonly Channel[]): Set<number> {
  const { porClave } = indice(channels);
  const ids = new Set<number>();
  for (const clave of claves) {
    for (const id of porClave.get(clave) ?? []) ids.add(id);
  }
  return ids;
}

/** Claves → ids en orden y sin repetir, para los recientes. */
export function idsEnOrden(claves: readonly string[], channels: readonly Channel[]): number[] {
  const { porClave } = indice(channels);
  const ids: number[] = [];
  for (const clave of claves) {
    const id = porClave.get(clave)?.[0];
    if (id !== undefined && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/**
 * Ids viejos → claves, contra la lista de hoy (lo que se ve ahora). `null` si aún no se
 * puede sin perder nada: con el recorte, un favorito que no vino se borraría.
 */
export function migrarIdsAClaves(
  idsViejos: readonly number[],
  channels: readonly Channel[],
  listaCompleta: boolean,
): string[] | null {
  if (channels.length === 0) return null;
  const claves: string[] = [];
  for (const id of idsViejos) {
    const clave = claveDeId(channels, id);
    if (clave === null) {
      if (!listaCompleta) return null;
      continue;
    }
    if (!claves.includes(clave)) claves.push(clave);
  }
  return claves;
}

/** Cualquiera de los dos formatos; lo raro da vacío sin reventar. */
export function leerGuardado(crudo: string | null): { claves: string[] } | { ids: number[] } | null {
  if (!crudo) return null;
  try {
    const valor: unknown = JSON.parse(crudo);
    if (!Array.isArray(valor)) return null;
    if (valor.every((v) => typeof v === "string")) return { claves: valor as string[] };
    if (valor.every((v) => typeof v === "number" && Number.isFinite(v))) return { ids: valor as number[] };
    return null;
  } catch {
    return null;
  }
}

/** Al completar el recorte puede haber cambiado el orden. La URL distingue homónimos. */
export function resolverSintonia(channels: readonly Channel[], elegido: Channel): Channel | null {
  const directo = channels[elegido.id - 1];
  if (directo === elegido) return directo;
  const clave = claveDeCanalEstable(elegido);
  const ids = indice(channels).porClave.get(clave);
  if (!ids) return null;
  const porId = (id: number) => channels[id - 1]?.id === id
    ? channels[id - 1]
    : channels.find((canal) => canal.id === id);
  const candidatos = ids.map(porId);
  return candidatos.find((canal) => canal?.streamUrl === elegido.streamUrl)
    ?? candidatos.find((canal) => canal?.id === elegido.id)
    ?? candidatos[0] ?? null;
}
