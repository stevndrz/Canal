import type { FuenteDeGuia } from "./epg";

/**
 * Guías juntadas (en un choque manda la primera): `EPG_URL` (si está, solo esa; `no` la apaga),
 * la diaria propia, la de la lista y las de respaldo, que cuentan como de quien despliega.
 */
/** ~170 canales con los `tvg-id` exactos de la lista, sin adivinar por nombre. Ver `scripts/guia/`. */
export const GUIA_DIARIA = "https://raw.githubusercontent.com/stevndrz/Canal/guia/guia.xml.gz";

export const GUIAS_DE_RESPALDO: readonly string[] = [
  /** open-epg.com Guatemala: 98 canales como se ven aquí, unos dos días por delante. Sin TN23. */
  "https://www.open-epg.com/files/guatemala1.xml.gz",
];

export function fuentesDeGuia(propia: string, deLaLista: string | null): FuenteDeGuia[] {
  if (propia.trim().toLowerCase() === "no") return [];
  const propias = propia
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean);
  if (propias.length > 0) return propias.map((url) => ({ url, deLaLista: false }));
  const fuentes: FuenteDeGuia[] = [{ url: GUIA_DIARIA, deLaLista: false }];
  if (deLaLista && deLaLista !== GUIA_DIARIA) fuentes.push({ url: deLaLista, deLaLista: true });
  for (const url of GUIAS_DE_RESPALDO) {
    if (url !== deLaLista) fuentes.push({ url, deLaLista: false });
  }
  return fuentes;
}
