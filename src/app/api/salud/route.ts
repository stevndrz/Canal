import { excedeLimite, identificarCliente, respuestaLimite } from "@/lib/limite-peticiones";
import { loadM3uPlaylist, type ParsedChannel } from "@/lib/m3u";
import { clasificarSonda, puntuarSonda } from "@/lib/sonda-salud";
import { leerConTope } from "@/lib/leer-con-tope";
import { paraRegistro } from "@/lib/url-segura";

/**
 * Sonda de una URL de emisión: responde, cuánto tarda y nota 0–100, para ordenar
 * respaldos sin que nadie tropiece primero. Caché corta: el vivo no cambia cada segundo.
 */

const SONDA_TIMEOUT_MS = 8000;
const SONDA_CACHE_MS = 10 * 60 * 1000;
const SONDA_MAX_URLS = 200;
const PRIMEROS_BYTES = 4096;

interface EntradaSonda {
  respuesta: {
    ok: boolean;
    ttffMs: number | null;
    esM3u8: boolean;
    puntos: number;
    estado: string;
  };
  expira: number;
}

const memoria = new Map<string, EntradaSonda>();

/**
 * Solo URLs de la lista de canales: aceptar cualquier `http(s)://` convertía el
 * servidor en recadero hacia la red interna o la nube (SSRF).
 */
const urlsPorLista = new WeakMap<ParsedChannel[], Set<string>>();

async function urlDeLaLista(url: string): Promise<boolean> {
  const { channels } = await loadM3uPlaylist();
  let urls = urlsPorLista.get(channels);
  if (!urls) {
    urls = new Set<string>();
    for (const canal of channels) {
      urls.add(canal.streamUrl);
      if (canal.streamUrlBackup) urls.add(canal.streamUrlBackup);
    }
    urlsPorLista.set(channels, urls);
  }
  return urls.has(url);
}

function leerCache(url: string): EntradaSonda["respuesta"] | null {
  const entrada = memoria.get(url);
  if (!entrada) return null;
  if (entrada.expira <= Date.now()) {
    memoria.delete(url);
    return null;
  }
  return entrada.respuesta;
}

function guardarCache(url: string, respuesta: EntradaSonda["respuesta"]): void {
  if (memoria.size >= SONDA_MAX_URLS) {
    const primera = memoria.keys().next().value;
    if (primera) memoria.delete(primera);
  }
  memoria.set(url, { respuesta, expira: Date.now() + SONDA_CACHE_MS });
}

export async function GET(request: Request) {
  if (excedeLimite(identificarCliente(request))) return respuestaLimite();

  const url = new URL(request.url).searchParams.get("url")?.trim() ?? "";
  if (!url || !/^https?:\/\//i.test(url)) {
    return Response.json({ error: "url-no-valida" }, { status: 400 });
  }
  // Antes de mirar la caché de sondas: una URL que salió de la lista deja de
  // sondearse aunque su resultado siga en memoria.
  if (!(await urlDeLaLista(url).catch(() => false))) {
    return Response.json({ error: "url-fuera-de-la-lista" }, { status: 403 });
  }

  const cacheada = leerCache(url);
  if (cacheada) {
    return Response.json(cacheada, { headers: { "Cache-Control": "no-store" } });
  }

  const inicio = Date.now();
  try {
    const respuesta = await fetch(url, {
      // Solo los primeros bytes: basta para saber si el origen responde y si
      // esto es una lista HLS de verdad.
      headers: { Range: `bytes=0-${PRIMEROS_BYTES - 1}` },
      signal: AbortSignal.timeout(SONDA_TIMEOUT_MS),
    });
    const ttffMs = Date.now() - inicio;
    // Se corta a mano: quien no hace caso de `Range` manda la emisión entera, que no acaba nunca,
    // y una señal buena salía como caída a los ocho segundos.
    const { bytes } = respuesta.ok ? await leerConTope(respuesta, PRIMEROS_BYTES) : { bytes: Buffer.alloc(0) };
    if (!respuesta.ok) await respuesta.body?.cancel();
    const esM3u8 = bytes.includes("#EXTM3U");
    // Un 206 parcial con cuerpo vale tanto como un 200: lo que importa es que
    // el origen respondió con algo legible.
    const ok = respuesta.ok && bytes.length > 0;
    const puntos = puntuarSonda({ ok, ttffMs, esM3u8 });
    const cuerpo = { ok, ttffMs, esM3u8, puntos, estado: clasificarSonda(puntos) };
    guardarCache(url, cuerpo);
    return Response.json(cuerpo, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(`❌ Sonda sin respuesta (${String(error)}) — ${paraRegistro(url)}`);
    const cuerpo = { ok: false, ttffMs: null, esM3u8: false, puntos: 0, estado: "mala" };
    guardarCache(url, cuerpo);
    return Response.json(cuerpo, { headers: { "Cache-Control": "no-store" } });
  }
}
