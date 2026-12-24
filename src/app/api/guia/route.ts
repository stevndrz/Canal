import { programasEnFranja } from "@/lib/epg";
import { listaConGuia } from "@/lib/lista-canales";
import type { ParsedChannel } from "@/lib/m3u";
import { normalizeChannelName } from "@/lib/text";
import { excedeLimite, identificarCliente, respuestaLimite } from "@/lib/limite-peticiones";

/**
 * Programación de unos pocos canales para la parrilla: no puede viajar con la
 * lista porque cada campo de `Channel` viaja 7.822 veces.
 */

/** Tope de amplificación: sin él, cualquiera hace recorrer la guía al servidor sin fin. */
const MAX_CANALES = 40;

/** Tope de franja pedida. Tres horas es lo que pinta la parrilla de una vez. */
const MAX_HORAS = 6;

/** La URL es la clave de caché del borde: un `desde` sin tope son URLs infinitas. */
const MARGEN_MS = 7 * 24 * 60 * 60 * 1000;

/** Tope de nombre de canal. Los de verdad no pasan de 60 caracteres. */
const MAX_LARGO_NOMBRE = 120;

/** Un programa, en tuplas: inicio, fin, título. */
type ProgramaTupla = [number, number, string];

/**
 * El cliente solo manda nombres: se resuelve el `tvg-id` para emparejar exacto en vez de caer
 * siempre al respaldo por nombre. Una vez por lista: son miles de nombres que normalizar.
 */
const tvgIdsPorLista = new WeakMap<ParsedChannel[], Map<string, string>>();

function tvgIdsDe(channels: ParsedChannel[]): Map<string, string> {
  let porNombre = tvgIdsPorLista.get(channels);
  if (!porNombre) {
    porNombre = new Map();
    for (const canal of channels) {
      if (!canal.tvgId) continue;
      const clave = normalizeChannelName(canal.name);
      if (!porNombre.has(clave)) porNombre.set(clave, canal.tvgId);
    }
    tvgIdsPorLista.set(channels, porNombre);
  }
  return porNombre;
}

export async function GET(request: Request) {
  // Mismo freno que el resto de las rutas: aquí se recorre la guía y se cruza
  // con la lista, y las dos cosas cuestan.
  if (excedeLimite(identificarCliente(request))) return respuestaLimite();

  const params = new URL(request.url).searchParams;

  /** Por nombre, que es como sabe buscar la guía; en el mismo orden en que se piden. */
  const nombres = (params.get("canales") ?? "")
    .split("\n")
    .map((nombre) => nombre.trim().slice(0, MAX_LARGO_NOMBRE))
    .filter(Boolean)
    .slice(0, MAX_CANALES);

  if (nombres.length === 0) {
    return Response.json({ error: "Falta la lista de canales" }, { status: 400 });
  }

  const desde = Number(params.get("desde"));
  const ahora = Date.now();
  if (
    !Number.isInteger(desde) ||
    desde < ahora - MARGEN_MS ||
    desde > ahora + MARGEN_MS
  ) {
    return Response.json({ error: "Falta un «desde» válido" }, { status: 400 });
  }

  const horas = Number(params.get("horas"));
  if (!Number.isInteger(horas) || horas <= 0 || horas > MAX_HORAS) {
    return Response.json({ error: "«horas» fuera de rango" }, { status: 400 });
  }
  const hasta = desde + horas * 60 * 60 * 1000;

  try {
    const { channels, guia } = await listaConGuia();

    if (!guia) {
      // Sin guía no es un error: forma correcta y vacía para que la parrilla salga de huecos.
      // Un minuto y sin alargarlo: puede ser que justo ahora no contestara.
      return Response.json(
        { programas: nombres.map(() => [] as ProgramaTupla[]), hayGuia: false },
        { headers: { "Cache-Control": "public, s-maxage=60" } },
      );
    }

    const tvgIdPorNombre = tvgIdsDe(channels);
    const programas: ProgramaTupla[][] = nombres.map((nombre) => {
      const tvgId = tvgIdPorNombre.get(normalizeChannelName(nombre)) ?? "";
      return programasEnFranja(guia, tvgId, nombre, desde, hasta).map(
        (p) => [p.start, p.stop, p.title] as ProgramaTupla,
      );
    });

    /**
     * «Hay guía» es que hay algo que enseñar: la guía por defecto casa con un solo
     * canal y la parrilla salía vacía como si funcionara.
     */
    const hayGuia = programas.some((lista) => lista.length > 0);

    return Response.json(
      { programas, hayGuia },
      {
        // Cinco minutos, igual que la lista: la guía en memoria dura diez y los
        // programas duran media hora larga. Nadie nota el desfase.
        headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" },
      },
    );
  } catch {
    return Response.json(
      { error: "guia-no-disponible" },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
