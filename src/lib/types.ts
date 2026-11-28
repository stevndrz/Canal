/**
 * Un canal. Cada campo aquí viaja 7.822 veces en el HTML (ya se quitaron cuatro que sumaban
 * 1,4 MB). Si se puede calcular en el cliente, se calcula allí; si es constante, no se manda.
 */
export interface Channel {
  id: number;
  name: string;
  number: string;
  category: string;
  logoUrl: string;
  streamUrl: string;
  /** Segunda fuente del mismo nombre; ausente, no vacía, cuando no la hay. */
  streamUrlBackup?: string;
  /** Ausentes sin EPG: una clave vacía pesa lo mismo que una llena. */
  currentProgram?: string;
  nextProgram?: string;
  /** Inicio y fin en ms, para la barra; ausentes = «sin datos», no «empieza ahora». */
  currentStart?: number;
  currentEnd?: number;
  nextStart?: number;
}

/** Vistas del App Shell. "player" es pantalla completa, no una vista de nav. */
export type ViewId =
  | "home"
  | "canales"
  | "buscar"
  | "fuente"
  | "ajustes"
  | "player";

export interface PlaybackSettings {
  lowLatencyMode: boolean;
  enableWorker: boolean;
  liveBufferLatencyChasing: boolean;
  startUnmuted: boolean;
  engine: "auto" | "hls" | "mpegts";
  /** `auto` deja medir al ABR; otro valor limita por altura. Sustituye a `calidadMaxima`. */
  calidad: "auto" | "480p" | "720p" | "1080p";
  /**
   * @deprecated Usar `calidad`. Se lee solo para migrar aparatos viejos.
   */
  calidadMaxima: boolean;
  /** Controles grandes y con etiqueta: para que pueda usarlos cualquiera de la casa. */
  bigControls: boolean;
  /** `contener` deja bandas; `llenar` recorta. Muchos canales emiten 4:3 dentro de 16:9. */
  ajusteImagen: "contener" | "llenar";
}

export const DEFAULT_PLAYBACK: PlaybackSettings = {
  lowLatencyMode: true,
  enableWorker: true,
  liveBufferLatencyChasing: true,
  startUnmuted: true,
  engine: "auto",
  bigControls: false,
  calidad: "auto",
  calidadMaxima: false,
  ajusteImagen: "contener",
};
