import { paqueteDeCanales } from "@/lib/lista-canales";
import { excedeLimite, identificarCliente, respuestaLimite } from "@/lib/limite-peticiones";

/**
 * La lista completa de canales: el HTML solo lleva los ~200 de la primera pantalla.
 * Esto sí se cachea en el borde y un JSON se interpreta más rápido en una tele.
 */
export async function GET(request: Request) {
  // Cachear en el borde no protege el origen del primer fallo de caché, y
  // construir esta respuesta son 7.822 canales.
  if (excedeLimite(identificarCliente(request))) return respuestaLimite();

  try {
    const { paquete, json, etag } = await paqueteDeCanales();
    if (paquete.canales.length === 0) return listaNoDisponible();

    /** Con la huella, la tele recibe un 304 sin cuerpo en vez de ~200 KB que ya tenía. */
    const cabeceras = {
      "Content-Type": "application/json; charset=utf-8",
      ETag: etag,
      // El navegador siempre pregunta (`max-age=0`); el borde guarda cinco
      // minutos, y hasta una hora sirviendo la copia vieja mientras refresca.
      "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=3600",
    };
    // El borde la devuelve como débil (`W/"…"`) al comprimir: es la misma.
    if (request.headers.get("if-none-match")?.replace(/^W\//, "") === etag) {
      return new Response(null, { status: 304, headers: cabeceras });
    }

    /**
     * Sin comprimir a propósito: Next reescribe `Content-Encoding` en rutas de API.
     * En Vercel lo comprime el borde (1,01 MB → ~276 KB).
     */
    return new Response(json, { headers: cabeceras });
  } catch {
    return listaNoDisponible();
  }
}

/** Un 200 vacío dejaría la lista sin canales en la caché del borde. */
function listaNoDisponible() {
  return Response.json(
    { error: "lista-no-disponible" },
    { status: 502, headers: { "Cache-Control": "no-store" } },
  );
}
