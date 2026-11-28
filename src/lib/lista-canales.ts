import "server-only";

import { createHash } from "node:crypto";
import { loadM3uPlaylist, type ParsedChannel } from "@/lib/m3u";
import { fetchGuias, getEpgEntry } from "@/lib/epg";
import { fuentesDeGuia } from "@/lib/fuentes-guia";
import {
  empaquetarCanales,
  type CanalDeOrigen,
  type PaqueteCanales,
} from "@/lib/canales-empaquetados";
import { serverConfig } from "@/lib/config.server";

/** Un solo constructor del paquete para el HTML y `/api/canales`: si difirieran, los `id` de favoritos no cuadrarían. */

/** Lo que se guarda entre peticiones para no rehacer el mismo trabajo. */
let memoria: { origen: unknown; paquete: PaqueteCanales; json: string; etag: string } | null = null;

/**
 * Una vez por descarga: `loadM3uPlaylist` devuelve el mismo array mientras dura su caché.
 * El JSON se guarda en texto, que es lo caro. La guía queda congelada esos cinco minutos.
 */
export async function paqueteDeCanales(): Promise<{ paquete: PaqueteCanales; json: string; etag: string }> {
  const { channels, epgUrl } = await loadM3uPlaylist();
  if (memoria?.origen === channels) return memoria;

  const conGuia = await conProgramacion(channels, epgUrl);
  const paquete = empaquetarCanales(conGuia);
  const json = JSON.stringify(paquete);
  // Huella del contenido, para que el navegador pueda preguntar «¿cambió?» y
  // recibir un 304 sin cuerpo en vez de la lista entera. Ver `/api/canales`.
  const etag = `"${createHash("sha1").update(json).digest("base64url")}"`;

  memoria = { origen: channels, paquete, json, etag };
  return memoria;
}

/** Solo si la hay: un `undefined` presente se serializa como `"$undefined"` (~700 KB en total). */
async function conProgramacion(
  canales: ParsedChannel[],
  epgDeLaLista: string | null,
): Promise<CanalDeOrigen[]> {
  // Opcional: sin guía la app funciona igual. Fuentes y confianza, en `fuentes-guia.ts` y `fetchEpg`.
  const epg = await fetchGuias(fuentesDeGuia(serverConfig().epgUrl, epgDeLaLista));
  if (!epg) return canales;

  // Corre una vez por descarga en el servidor, no en cada re-render.
  const ahora = Date.now();

  return canales.map((canal) => {
    const entrada = getEpgEntry(epg, canal.tvgId, canal.name, ahora);
    if (!entrada) return canal;

    const base = { ...canal };
    if (entrada.current?.title) base.currentProgram = entrada.current.title;
    if (entrada.next?.title) base.nextProgram = entrada.next.title;
    if (entrada.current?.start !== undefined) base.currentStart = entrada.current.start;
    if (entrada.current?.stop !== undefined) base.currentEnd = entrada.current.stop;
    if (entrada.next?.start !== undefined) base.nextStart = entrada.next.start;
    return base;
  });
}
