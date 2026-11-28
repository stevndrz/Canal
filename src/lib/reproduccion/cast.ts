/** Decisiones puras de transmitir, para probarlas sin SDK ni Chromecast. */

/** Lo que se le declara al receptor sobre un medio HLS. */
export interface FormatoHls {
  segmento: string;
  video: string;
}

/** `x-mpegurl` para un MPD hace que el receptor lo rechace y la sesión quede colgada. */
export function tipoDeContenido(url: string): string {
  const ruta = url.split("?")[0].toLowerCase();
  if (ruta.endsWith(".mpd")) return "application/dash+xml";
  if (ruta.endsWith(".mp4")) return "video/mp4";
  if (ruta.endsWith(".webm")) return "video/webm";
  return "application/x-mpegurl";
}

/** ¿Este medio necesita que le declaremos el contenedor de los fragmentos? */
export function esHls(tipoContenido: string): boolean {
  return tipoContenido === "application/x-mpegurl";
}

/** El receptor no adivina el contenedor: sin declarar TS, las listas IPTV fallaban con `load_failed`. */
export function formatoHls(
  enumSegmento?: Record<string, string>,
  enumVideo?: Record<string, string>,
): FormatoHls {
  return {
    segmento: enumSegmento?.TS ?? "ts",
    video: enumVideo?.MPEG2_TS ?? "mpeg2_ts",
  };
}

/** Cerrar el selector de pantallas no es un error que merezca avisar. */
export function esCancelacion(error: unknown): boolean {
  const codigo = (error as { code?: string })?.code ?? String(error ?? "");
  return /cancel/i.test(codigo);
}

/** Con el código entre paréntesis: sin él no se distingue formato de red, y en la tele no hay consola. */
export function describirErrorCast(error: unknown): string {
  const fallo = error as { code?: string; description?: string | null } | null;
  const codigo = fallo?.code ?? "";

  const base =
    codigo === "load_failed"
      ? "La pantalla no pudo abrir esta emisión: casi siempre es que el canal rechaza al Chromecast o que su formato no le entra."
      : codigo === "timeout"
        ? "La pantalla tardó demasiado en responder."
        : codigo === "session_error"
          ? "Se perdió la conexión con la pantalla."
          : codigo === "channel_error"
            ? "Se cortó la comunicación con la pantalla. Comprueba que sigue en la misma red."
            : "No se pudo transmitir a esa pantalla.";

  const detalle = [codigo, fallo?.description].filter(Boolean).join(" · ");
  return detalle ? `${base} (${detalle})` : base;
}

/** `sin-pantallas` no es «desconectado»: AirPlay puede estar emitiendo. */
export type EstadoCast = "sin-pantallas" | "no-conectado" | "conectando" | "conectado";

/** `conectado` no es «se ve en la tele»: la emisión se enciende al terminar `loadMedia`; aquí solo se apaga. */
export function emisionTrasEstado(emitiendo: boolean, estado: EstadoCast): boolean {
  // Google Cast no manda aquí: no se toca lo que haya puesto AirPlay.
  if (estado === "sin-pantallas") return emitiendo;
  return estado === "conectado" ? emitiendo : false;
}
