/**
 * Un navegador no habla BitTorrent, pero el `ws=` (web seed) de un magnet es una URL HTTP
 * del archivo. Sin cliente de torrents: ~600 KB para todos que sin web seed no servirían.
 */

/** Lo que se puede leer de un magnet sin salir a la red. */
export interface MagnetLeido {
  /** El hash del contenido (`xt=urn:btih:…`), en minúsculas. */
  infohash: string;
  /** Nombre sugerido (`dn=`), si lo trae. */
  nombre: string;
  /** Rastreadores anunciados (`tr=`). Se guardan por diagnóstico. */
  rastreadores: string[];
  /** Réplicas HTTP (`ws=` y la variante vieja `as=`): con alguna, se reproduce sin torrents. */
  replicasHttp: string[];
}

/** ¿Este texto es un enlace magnet? */
export function esMagnet(texto: string): boolean {
  return texto.trim().toLowerCase().startsWith("magnet:?");
}

/** `null` si no es magnet o no trae infohash (hex de 40 o base32 de 32, en minúsculas). */
export function leerMagnet(texto: string): MagnetLeido | null {
  if (!esMagnet(texto)) return null;

  let params: URLSearchParams;
  try {
    // `magnet:?x=y` no es una URL jerárquica, así que `new URL()` no da un
    // `searchParams` utilizable en todos los motores. Se parte a mano.
    params = new URLSearchParams(texto.trim().slice("magnet:?".length));
  } catch {
    return null;
  }

  const infohash = params
    .getAll("xt")
    .map((xt) => /^urn:btih:([0-9a-f]{40}|[a-z2-7]{32})$/i.exec(xt.trim())?.[1])
    .find(Boolean);

  if (!infohash) return null;

  return {
    infohash: infohash.toLowerCase(),
    nombre: params.get("dn")?.trim() ?? "",
    rastreadores: params.getAll("tr").filter(Boolean),
    // `as` (acceptable source) es la forma antigua de lo mismo. Se aceptan las
    // dos y se quedan solo las que de verdad se pueden pedir por HTTP.
    replicasHttp: [...params.getAll("ws"), ...params.getAll("as")]
      .map((u) => u.trim())
      .filter((u) => /^https?:\/\//i.test(u)),
  };
}

/** `null` es la respuesta normal para casi todos los magnet: se explica, no se reintenta. */
export function fuenteReproducible(magnet: MagnetLeido): string | null {
  return magnet.replicasHttp[0] ?? null;
}

/** Con el porqué: sin él, «no se puede» parece un capricho y se intenta cinco veces. */
export function avisoDeMagnet(magnet: MagnetLeido): string {
  if (fuenteReproducible(magnet)) {
    return "Este magnet trae una copia por HTTP (web seed) y se reproduce directamente, sin descargar el torrent.";
  }
  return (
    "Un magnet no lleva el vídeo dentro: lleva su huella y una lista de dónde buscarlo, " +
    "y para pedirlo hay que hablar BitTorrent con otros ordenadores. Un navegador no puede " +
    "hacerlo. Lo que sí funciona: abrirlo en una aplicación de torrents y, cuando termine, " +
    "pegar aquí el archivo .mp4 resultante."
  );
}
