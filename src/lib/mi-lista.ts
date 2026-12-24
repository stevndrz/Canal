import { interpretarLista, interpretarObjeto } from "@/lib/almacen-local";
import type { CardItem } from "@/lib/media-item";

/**
 * «Mi lista»: cada clave guardada y su tarjeta, o `null` si aún no se conoce. Solo con la clave, un
 * título se veía nada más los días que venía en alguna fila de TMDB: seguía guardado, pero invisible.
 */
export type MiLista = ReadonlyMap<string, CardItem | null>;

type Tarjetas = Record<string, CardItem>;

/** Lo guardado puede ser de otra versión: sin un título que enseñar, no es una tarjeta. */
function tarjetaDe(tarjetas: Tarjetas, clave: string): CardItem | null {
  const tarjeta: Partial<CardItem> | null | undefined = Object.hasOwn(tarjetas, clave) ? tarjetas[clave] : null;
  return typeof tarjeta?.title === "string" ? { ...(tarjeta as CardItem), key: clave } : null;
}

export function interpretarMiLista(claves: string | null, tarjetas: string | null): MiLista {
  const guardadas = interpretarObjeto<Tarjetas>(tarjetas, {});
  return new Map((interpretarLista<string>(claves) ?? []).map((clave) => [clave, tarjetaDe(guardadas, clave)]));
}

/** Las tarjetas que hay que guardar: solo las de lo que sigue en la lista, con las nuevas encima. */
export function tarjetasAlDia(lista: MiLista, nuevas: readonly CardItem[]): Tarjetas {
  const porClave = new Map(nuevas.map((tarjeta) => [tarjeta.key, tarjeta]));
  const salida: Tarjetas = {};
  for (const [clave, guardada] of lista) {
    const tarjeta = porClave.get(clave) ?? guardada;
    if (tarjeta) salida[clave] = tarjeta;
  }
  return salida;
}
