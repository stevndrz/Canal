/**
 * Teclas del mando que llegan sin nombre (Tizen 4 y 5: solo `keyCode`). Los `VK_*` son comunes a
 * Tizen, webOS y Android TV. Flechas, OK y Atrás no: llegan con nombre en todas partes.
 */

/** Lo que el reproductor sabe hacer con una tecla del mando. */
export type AccionDeMando =
  | "reproducir"
  | "parar"
  | "canal-arriba"
  | "canal-abajo"
  | "subir-volumen"
  | "info";

/** Play y Pause van a «reproducir»: casi siempre hay un solo botón que alterna. */
const POR_CODIGO: ReadonlyMap<number, AccionDeMando> = new Map([
  [10252, "reproducir"], // MediaPlayPause (Tizen)
  [415, "reproducir"], // MediaPlay
  [19, "reproducir"], // MediaPause
  [413, "parar"], // MediaStop
  [427, "canal-arriba"], // ChannelUp
  [428, "canal-abajo"], // ChannelDown
  [175, "subir-volumen"], // VolumeUp (el keyCode estándar que usa Chromium)
  [24, "subir-volumen"], // KEYCODE_VOLUME_UP de Android, por si llega en crudo
  [457, "info"], // Info (Samsung y LG)
  /** LG manda CH+/CH− como 33/34 (RePág/AvPág); en un PC, AvPág zapea, que es lo esperable. */
  [33, "canal-arriba"], // ChannelUp de LG webOS (PageUp)
  [34, "canal-abajo"], // ChannelDown de LG webOS (PageDown)
]);

/** Nombre de `event.key` → acción, para los navegadores que sí lo mandan. */
const POR_NOMBRE: ReadonlyMap<string, AccionDeMando> = new Map([
  ["MediaPlayPause", "reproducir"],
  ["MediaPlay", "reproducir"],
  ["MediaPause", "reproducir"],
  ["MediaTrackNext", "canal-arriba"],
  ["MediaTrackPrevious", "canal-abajo"],
  ["ChannelUp", "canal-arriba"],
  ["ChannelDown", "canal-abajo"],
  ["MediaStop", "parar"],
  ["AudioVolumeUp", "subir-volumen"],
  ["VolumeUp", "subir-volumen"],
  ["Info", "info"],
]);

/** Primero el nombre (navegadores modernos y pruebas); el código es para las teles viejas. */
export function accionDeTecla(evento: {
  key?: string;
  keyCode?: number;
}): AccionDeMando | null {
  const porNombre = evento.key ? POR_NOMBRE.get(evento.key) : undefined;
  if (porNombre) return porNombre;
  return (evento.keyCode !== undefined ? POR_CODIGO.get(evento.keyCode) : undefined) ?? null;
}

/**
 * Lo que hay que reclamar con `registerKey`: Samsung no entrega reproducción, números ni Info
 * hasta que la app los pide. Lo hace `empaque/tizen/index.html`, donde existe `tizen`.
 */
export const TECLAS_A_REGISTRAR = [
  "MediaPlayPause",
  "MediaPlay",
  "MediaPause",
  "MediaStop",
  "ChannelUp",
  "ChannelDown",
  "Info",
  "0",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
] as const;
