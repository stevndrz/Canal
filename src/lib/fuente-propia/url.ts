import { avisoDeMagnet, esMagnet, fuenteReproducible, leerMagnet } from "./magnet";
import type { ClaseFuente } from "./types";
import { extensionDe } from "@/lib/extension";

/**
 * Qué es un enlace por su forma, sin petición (un `HEAD` ajeno falla por CORS). Lo desconocido
 * cae en HLS. Comparte `extensionDe` con `claseDeEmision`, no el vocabulario.
 */
export function claseDeUrl(url: string): ClaseFuente {
  if (esMagnet(url)) return "magnet";
  switch (extensionDe(url)) {
    case "m3u8":
      return "hls";
    case "ts":
    case "flv":
      return "mpegts";
    case "mkv":
      return "matroska";
    case "mp4":
    case "webm":
    case "mov":
    case "m4v":
      return "nativo";
    default:
      return "desconocida";
  }
}

/** `.mkv` es un contenedor que casi ningún navegador abre: se acepta, pero se avisa antes. */
export function avisoDeClase(clase: ClaseFuente): string {
  if (clase === "matroska") {
    return "Los archivos .mkv casi nunca se reproducen en un navegador: es un contenedor que depende de lo que lleve dentro. Si no arranca, convertirlo a .mp4 lo arregla.";
  }
  if (clase === "desconocida") {
    return "No se reconoce el formato por el enlace. Se intentará como HLS, que es lo más habitual.";
  }
  return "";
}

/** Parece un hash y no un nombre: largo, sin espacios y casi todo hexadecimal. */
function pareceHash(texto: string): boolean {
  const compacto = texto.replace(/\s+/g, "");
  if (compacto.length < 16) return false;
  const hex = (compacto.match(/[0-9a-f]/gi) ?? []).length;
  return hex / compacto.length > 0.8;
}

/** El nombre del archivo; si es un hash de servidor de descarga, el del servidor. */
export function tituloDesdeUrl(url: string): string {
  // Un magnet lleva su propio nombre en `dn=`, y suele ser el mejor que hay.
  const magnet = leerMagnet(url);
  if (magnet) {
    return magnet.nombre.replace(/[._]+/g, " ").trim() || `Torrent ${magnet.infohash.slice(0, 8)}`;
  }

  try {
    const { pathname, hostname } = new URL(url);
    const archivo = decodeURIComponent(pathname.split("/").filter(Boolean).pop() ?? "");
    const legible = archivo
      .replace(/\.[a-z0-9]{2,5}$/i, "")
      .replace(/[._-]+/g, " ")
      .trim();
    if (!legible || pareceHash(legible)) return hostname.replace(/^www\./, "");
    return legible;
  } catch {
    return "Fuente sin título";
  }
}

/** Las URLs firmadas caducan sin avisar: se avisa antes, o mañana parecerá un fallo de la app. */
export function esEnlaceFirmado(url: string): boolean {
  try {
    const params = new URL(url).searchParams;
    return ["t", "token", "s", "sig", "signature", "e", "expires", "exp"].some((clave) =>
      params.has(clave),
    );
  } catch {
    return false;
  }
}

/** Solo `http(s)`: que un `javascript:` o un `data:` no acabe en el `src` de un `<video>`. */
export function urlUtilizable(url: string): boolean {
  try {
    const { protocol } = new URL(url);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

/** Lo que se puede hacer con lo que la persona acaba de pegar. */
export type FuenteResuelta =
  | { ok: true; url: string; magnet?: string; aviso: string }
  | { ok: false; motivo: string };

/** Lo pegado → reproducible o el motivo, en un solo sitio: enlace, magnet con réplica o magnet sin ella. */
export function resolverFuente(entrada: string): FuenteResuelta {
  const limpia = entrada.trim();

  const magnet = leerMagnet(limpia);
  if (magnet) {
    const replica = fuenteReproducible(magnet);
    if (!replica) return { ok: false, motivo: avisoDeMagnet(magnet) };
    return { ok: true, url: replica, magnet: limpia, aviso: avisoDeMagnet(magnet) };
  }

  if (esMagnet(limpia)) {
    return { ok: false, motivo: "Ese magnet está incompleto: no se le encuentra el identificador." };
  }

  if (!urlUtilizable(limpia)) {
    return { ok: false, motivo: "Tiene que ser un enlace http://, https:// o magnet:" };
  }

  return { ok: true, url: limpia, aviso: avisoDeClase(claseDeUrl(limpia)) };
}
