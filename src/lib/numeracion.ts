import type { Region } from "@/lib/origenes";
import { regionDePais } from "@/lib/origenes";
import { normalizeChannelName, normalizeText } from "@/lib/text";

/**
 * Números sin repetir (antes había 885 duplicados): fijos para los de Guatemala, un bloque
 * por región y por nombre dentro. Orden sin `Intl.Collator`, para que servidor y tele coincidan.
 */

/** Dónde empieza el bloque de cada región. */
export const INICIO_DE_BLOQUE: Record<Region, number> = {
  guatemala: 30,
  centroamerica: 100,
  mexico: 300,
  caribe: 500,
  sudamerica: 1000,
  espana: 2000,
  eeuu: 3000,
  mundo: 5000,
  "sin-pais": 9000,
};

/** Dónde se acaba (incluido). Pasarse no rompe nada, pero lo vigila la prueba. */
export const FIN_DE_BLOQUE: Record<Region, number> = {
  guatemala: 99,
  centroamerica: 299,
  mexico: 499,
  caribe: 799,
  sudamerica: 1999,
  espana: 2499,
  eeuu: 4999,
  mundo: 8999,
  "sin-pais": 9999,
};

/** Solo para canales de Guatemala; hueco del 1 al 29 para más. */
export const FIJOS_DE_GUATEMALA: ReadonlyMap<string, number> = new Map([
  ["canal3", 3],
  ["canal7", 7],
  ["tn23", 23],
  ["guatevision", 25],
]);

/** Lo mínimo de un canal para numerarlo. */
export interface ParaNumerar {
  nombre: string;
  /** Código ISO del país (`gt`, `mx`…) o vacío. */
  pais: string;
  /** Para desempatar dos canales con el mismo nombre en la misma región. */
  url: string;
}

const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Cifras rellenadas con ceros: «Canal 13» antes que «Canal 100», igual en cualquier navegador. */
const CIFRAS = /\d+/g;
const claveNatural = (texto: string) => texto.replace(CIFRAS, (cifras) => cifras.padStart(8, "0"));

/** El número de cada canal, en el mismo orden en que llegan. */
export function numerarCanales(canales: readonly ParaNumerar[]): number[] {
  const numeros = new Array<number>(canales.length);
  const porRegion = new Map<Region, { indice: number; clave: string; nombre: string; url: string }[]>();
  const fijosUsados = new Set<number>();

  canales.forEach((canal, indice) => {
    const region = regionDePais(canal.pais);
    if (region === "guatemala") {
      const fijo = FIJOS_DE_GUATEMALA.get(normalizeChannelName(canal.nombre));
      // El primero con ese nombre se queda el fijo; si la lista trae dos, el
      // segundo va al bloque como cualquier otro.
      if (fijo !== undefined && !fijosUsados.has(fijo)) {
        fijosUsados.add(fijo);
        numeros[indice] = fijo;
        return;
      }
    }
    const lista = porRegion.get(region) ?? [];
    lista.push({ indice, clave: claveNatural(normalizeText(canal.nombre).trim()), nombre: canal.nombre, url: canal.url });
    porRegion.set(region, lista);
  });

  for (const [region, lista] of porRegion) {
    lista.sort((a, b) => comparar(a.clave, b.clave) || comparar(a.nombre, b.nombre) || comparar(a.url, b.url));
    lista.forEach(({ indice }, i) => {
      numeros[indice] = INICIO_DE_BLOQUE[region] + i;
    });
  }
  return numeros;
}
