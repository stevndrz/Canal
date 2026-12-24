import "server-only";

import { createHash } from "node:crypto";
import { loadM3uPlaylist, type ParsedChannel } from "@/lib/m3u";
import { fetchGuias, getEpgEntry, type EpgGuide } from "@/lib/epg";
import { fuentesDeGuia } from "@/lib/fuentes-guia";
import {
  empaquetarCanales,
  type CanalDeOrigen,
  type PaqueteCanales,
} from "@/lib/canales-empaquetados";
import { serverConfig } from "@/lib/config.server";

/** La lista y su guía. Las fijas se piden a la vez que la lista: en frío iban una detrás de otra. */
export async function listaConGuia(): Promise<{ channels: ParsedChannel[]; guia: EpgGuide | null }> {
  const { epgUrl: propia } = serverConfig();
  const [{ channels, epgUrl: deLaLista }] = await Promise.all([
    loadM3uPlaylist(),
    fetchGuias(fuentesDeGuia(propia, null)),
  ]);
  // Fuentes y confianza, en `fuentes-guia.ts` y `epg.ts`. Las de arriba ya están en memoria.
  return { channels, guia: await fetchGuias(fuentesDeGuia(propia, deLaLista)) };
}

interface PaqueteListo {
  paquete: PaqueteCanales;
  json: string;
  etag: string;
}

/** Aunque la lista no cambie, lo que dan ahora sí. */
const VIGENCIA_MS = 5 * 60_000;

/** Lo que se guarda entre peticiones para no rehacer el mismo trabajo. */
let memoria: (PaqueteListo & { channels: unknown; guia: unknown; hasta: number }) | null = null;

/**
 * Un solo constructor del paquete para el HTML y `/api/canales`: si difirieran, los `id` de
 * favoritos no cuadrarían. Se rehace si cambia la lista o la guía, o a los cinco minutos.
 */
export async function paqueteDeCanales(): Promise<PaqueteListo> {
  const { channels, guia } = await listaConGuia();
  const ahora = Date.now();
  if (memoria && memoria.channels === channels && memoria.guia === guia && ahora < memoria.hasta) return memoria;

  const paquete = empaquetarCanales(conProgramacion(channels, guia, ahora));
  // El JSON se guarda en texto, que es lo caro.
  const json = JSON.stringify(paquete);
  // Huella del contenido, para que el navegador pueda preguntar «¿cambió?» y
  // recibir un 304 sin cuerpo en vez de la lista entera. Ver `/api/canales`.
  const etag = `"${createHash("sha1").update(json).digest("base64url")}"`;

  memoria = { channels, guia, hasta: ahora + VIGENCIA_MS, paquete, json, etag };
  return memoria;
}

/** Solo si la hay: un `undefined` presente se serializa como `"$undefined"` (~700 KB en total). */
function conProgramacion(canales: ParsedChannel[], epg: EpgGuide | null, ahora: number): CanalDeOrigen[] {
  // Opcional: sin guía la app funciona igual.
  if (!epg) return canales;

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
