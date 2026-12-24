import { numerarServidores, servidoresEmbed } from "@/lib/catalog/providers";
import { esTelevisorUA } from "@/lib/dispositivo";
import { fetchTitle } from "@/lib/catalog/tmdb";
import { fuentesDirectas, stremioActivo } from "@/lib/resolvers/stremio";
import type { MediaType } from "@/lib/catalog/types";
import type { ServidorStream } from "@/lib/resolvers/types";
import { excedeLimite, identificarCliente, respuestaLimite } from "@/lib/limite-peticiones";
import { servidoresConElTitulo } from "@/lib/catalog/disponibilidad";

/**
 * Servidores para reproducir un título, al instante: embeds y, si hay addons de
 * Stremio, enlaces directos sin anuncios.
 */
/**
 * Topes del espacio de claves: estos valores forman la clave de caché de
 * `disponibilidad.ts`; sin techo, cada petición sería un fallo de caché.
 */
const MAX_TMDB_ID = 100_000_000;
const MAX_TEMPORADA = 1_000;
const MAX_EPISODIO = 10_000;

/** El número si está dentro de lo razonable; si no, nada. */
function enRango(valor: string | null, tope: number): number | undefined {
  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero <= 0 || numero > tope) return undefined;
  return numero;
}

export async function GET(request: Request) {
  /** La ruta que más amplifica: una petición dispara TMDB más un viaje por manifiesto. */
  if (excedeLimite(identificarCliente(request))) return respuestaLimite();

  const params = new URL(request.url).searchParams;

  const tmdbId = Number(params.get("tmdbId"));
  if (!Number.isInteger(tmdbId) || tmdbId <= 0 || tmdbId > MAX_TMDB_ID) {
    return Response.json({ error: "Falta un tmdbId válido" }, { status: 400 });
  }

  // Lo desconocido se trata como película: es el caso sin temporada/episodio.
  const type: MediaType = params.get("type") === "tv" ? "tv" : "movie";
  const season = enRango(params.get("season"), MAX_TEMPORADA);
  const episode = enRango(params.get("episode"), MAX_EPISODIO);

  /** En un televisor, los de puerta antirrobot van los últimos (ver `ordenarParaTelevisor`). */
  const enTelevisor = esTelevisorUA(request.headers.get("user-agent") ?? "");
  const candidatos = servidoresEmbed(type, { tmdbId, season, episode }, enTelevisor);

  /** Las dos cosas a la vez: cada una puede tardar varios segundos y no dependen entre sí. */
  const [conElTitulo, directos] = await Promise.all([
    // Fuera los que ya dijeron que no tienen el título, para no enseñar su «Not Found».
    servidoresConElTitulo(candidatos),
    enlacesDirectos(tmdbId, type, season ?? 1, episode ?? 1),
  ]);
  const servidores = [...numerarServidores(conElTitulo), ...directos];

  return Response.json(
    { servidores },
    // Sin caché compartida: qué proveedores están activos puede cambiar.
    { headers: { "Cache-Control": "no-store" } }
  );
}

/** Servidores «Directo»: enlaces sin anuncios vía addons de Stremio, si hay alguno configurado. */
async function enlacesDirectos(
  tmdbId: number,
  type: MediaType,
  temporada: number,
  episodio: number,
): Promise<ServidorStream[]> {
  if (!stremioActivo()) return [];
  const ficha = await fetchTitle(tmdbId, type);
  return fuentesDirectas(type, ficha?.imdbId ?? null, temporada, episodio);
}
