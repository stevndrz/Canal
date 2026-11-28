import { searchCatalog } from "@/lib/catalog/discover";
import { catalogToCard, type CardItem } from "@/lib/media-item";
import { excedeLimite, identificarCliente, respuestaLimite } from "@/lib/limite-peticiones";

/**
 * Búsqueda de títulos para Buscar: la credencial de TMDB no sale al navegador.
 * Los canales no pasan por aquí: se filtran en memoria en el cliente.
 */

/** Sin tope, cada consulta distinta es un fallo de caché y un viaje a TMDB con nuestra credencial. */
const MAX_CONSULTA = 80;

export async function GET(request: Request) {
  // El límite de TMDB va contra la credencial: sin freno, esto es un proxy gratis de TMDB.
  if (excedeLimite(identificarCliente(request))) return respuestaLimite();

  const consulta = new URL(request.url).searchParams.get("q")?.trim() ?? "";

  // Con una sola letra TMDB devuelve ruido y gasta una petición por pulsación.
  // No es un fallo: la interfaz ya pide «al menos dos letras» antes de llamar.
  if (consulta.length < 2 || consulta.length > MAX_CONSULTA) {
    return Response.json({ resultados: [] as CardItem[], disponible: true });
  }

  const fichas = await searchCatalog(consulta).catch(() => null);

  /**
   * Sin TMDB: 503 con `disponible: false` para no confundirlo con «sin resultados»,
   * y `no-store` para que el fallo no se quede en caché.
   */
  if (fichas === null) {
    return Response.json(
      { resultados: [] as CardItem[], disponible: false },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return Response.json(
    {
      resultados: fichas.map((ficha) => ({
        ...catalogToCard(ficha),
        mediaType: ficha.mediaType,
        id: ficha.id,
      })),
      disponible: true,
    },
    {
      // Media hora de caché compartida: buscar "batman" dos veces seguidas
      // no debe costar dos viajes a TMDB.
      headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" },
    },
  );
}
