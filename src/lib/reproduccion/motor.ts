import type HlsType from "hls.js";
import { extensionDe } from "@/lib/extension";
import type MpegtsType from "mpegts.js";

/** Qué librería reproduce cada enlace y cómo se conecta al `<video>`, sin estado de React. */

export type ClaseDeEmision = "hls" | "mpegts" | "flv" | "native";

export type CalidadVideo = "auto" | "480p" | "720p" | "1080p";

/** Alturas máximas por escalón del selector. */
export const ALTURA_POR_CALIDAD: Record<Exclude<CalidadVideo, "auto">, number> = {
  "480p": 480,
  "720p": 720,
  "1080p": 1080,
};

/** `calidadMaxima: true` con `auto` es un ajuste viejo (1080p); el selector nuevo escribe los dos campos. */
export function resolverCalidad(
  calidad: CalidadVideo | undefined,
  calidadMaxima?: boolean,
): CalidadVideo {
  if (calidad === "auto" && calidadMaxima) return "1080p";
  if (calidad) return calidad;
  return calidadMaxima ? "1080p" : "auto";
}

/** Hasta la altura pedida (los manifiestos no son exactos); sin tope, -1 = automático. */
export function nivelMaxParaCalidad(
  alturas: (number | undefined)[],
  calidad: CalidadVideo,
): number {
  if (calidad === "auto" || alturas.length === 0) return -1;
  const tope = ALTURA_POR_CALIDAD[calidad];
  let mejor = -1;
  for (let i = 0; i < alturas.length; i += 1) {
    const altura = alturas[i] ?? 0;
    if (altura > 0 && altura <= tope) mejor = i;
  }
  // Todo supera el tope (solo hay 1080p y se pidió 480p): el más bajo sigue
  // siendo mejor que no poner nada.
  if (mejor === -1) {
    let menor = 0;
    for (let i = 1; i < alturas.length; i += 1) {
      if ((alturas[i] ?? Infinity) < (alturas[menor] ?? Infinity)) menor = i;
    }
    return menor;
  }
  return mejor;
}

/** Por defecto HLS, el formato dominante aunque la URL no acabe en `.m3u8`. Coincide con `claseDeUrl` (`extension.test.ts`). */
export function claseDeEmision(url: string): ClaseDeEmision {
  switch (extensionDe(url)) {
    case "flv":
      return "flv";
    case "ts":
      return "mpegts";
    case "mp4":
    case "webm":
    case "mkv":
    case "mov":
      return "native";
    // Lo desconocido cae en HLS, que es lo que emite casi toda lista M3U.
    default:
      return "hls";
  }
}

/** Una sola descarga, pero solo se recuerda la que salió bien: un corte no puede durar hasta recargar. */
export function unaVez<T>(cargar: () => Promise<T>): () => Promise<T> {
  let pedida: Promise<T> | null = null;
  return () => {
    pedida ??= cargar().catch((error: unknown) => {
      pedida = null;
      throw error;
    });
    return pedida;
  };
}

/**
 * Carga diferida: un `import` de módulo tocaría `self` en el servidor. Compartido con
 * `native-player.tsx`, para no pagar ~580 KB por un `.mp4`.
 */
export const cargarHls = unaVez<typeof HlsType>(() => import("hls.js").then((m) => m.default));

const cargarMpegts = unaVez<typeof MpegtsType>(() => import("mpegts.js").then((m) => m.default));

/** Lo que hay que destruir al cambiar de canal o desmontar. */
export interface MotorMontado {
  hls: HlsType | null;
  mpegts: ReturnType<typeof MpegtsType.createPlayer> | null;
}

/** Solo lo que usa el motor: un ajuste ajeno en las dependencias reiniciaría la emisión. */
export interface AjustesMotor {
  enableWorker: boolean;
  lowLatencyMode: boolean;
  liveBufferLatencyChasing: boolean;
  calidadMaxima: boolean;
  /** Selector nuevo. Ausente en ajustes viejos: lo resuelve `resolverCalidad`. */
  calidad?: CalidadVideo;
}

export interface ConfigHlsResuelta {
  startLevel: number;
  capLevelToPlayerSize: boolean;
  maxMaxBufferLength: number;
}

/** `auto` es el ABR clásico; un escalón arranca arriba y no capa por tamaño. */
export function configArranqueParaCalidad(calidad: CalidadVideo): ConfigHlsResuelta {
  if (calidad === "auto") {
    return { startLevel: -1, capLevelToPlayerSize: true, maxMaxBufferLength: 40 };
  }
  return { startLevel: Infinity, capLevelToPlayerSize: false, maxMaxBufferLength: 60 };
}

/** En caliente: limita el nivel máximo y baja si el actual queda fuera. */
export function fijarCalidad(
  hls: {
    levels?: { height?: number }[];
    currentLevel?: number;
    nextLevel?: number;
    loadLevel?: number;
  } | null | undefined,
  calidad: CalidadVideo,
): void {
  if (!hls || !Array.isArray(hls.levels) || hls.levels.length === 0) return;
  // hls.js usa -1 como «automático»: con auto se suelta el tope y se deja al ABR.
  const max = nivelMaxParaCalidad(
    hls.levels.map((n) => n?.height),
    calidad,
  );
  if (max < 0) {
    if (typeof hls.nextLevel === "number") hls.nextLevel = -1;
    if (typeof hls.loadLevel === "number") hls.loadLevel = -1;
    return;
  }
  if (typeof hls.currentLevel === "number" && hls.currentLevel > max) {
    hls.currentLevel = max;
  } else if (typeof hls.nextLevel === "number") {
    hls.nextLevel = Math.min(hls.nextLevel < 0 ? max : hls.nextLevel, max);
  }
}

export interface OpcionesMotor {
  video: HTMLVideoElement;
  url: string;
  clase: ClaseDeEmision;
  settings: AjustesMotor;
  /** El canal cambió mientras se cargaba la librería: hay que abandonar. */
  cancelado: () => boolean;
  alPoderReproducir: () => void;
  alFallar: () => void;
}

/** `cancelado()` tras cada espera: si se cambió de canal, habría dos motores en el mismo `<video>`. */
export async function montarMotor(opciones: OpcionesMotor): Promise<MotorMontado> {
  const { clase } = opciones;
  if (clase === "hls") return montarHls(opciones);
  if (clase === "mpegts" || clase === "flv") return montarMpegts(opciones);
  return montarNativo(opciones);
}

/** AirPlay solo transmite reproducción nativa: con MSE la tele se queda en negro. */
export function prefiereNativoPorAirplay(video: HTMLVideoElement): boolean {
  return (
    typeof video.canPlayType === "function" &&
    video.canPlayType("application/vnd.apple.mpegurl") !== "" &&
    typeof window.WebKitPlaybackTargetAvailabilityEvent !== "undefined"
  );
}

/** Red se recarga; medios se recupera una sola vez (dos dejan un trozo en bucle en teles con MSE malo). */
export const INTENTOS_RECUPERACION = 3;

export interface EstadoRecuperacion {
  intentos: number;
  mediosRecuperados: boolean;
}

export type PlanAnteError = "reintentar-red" | "reintentar-medios" | "abandonar";

export function planAnteErrorFatal(
  estado: EstadoRecuperacion,
  tipo: "red" | "medios" | "otro",
): PlanAnteError {
  if (tipo === "otro") return "abandonar";
  if (estado.intentos >= INTENTOS_RECUPERACION) return "abandonar";
  if (tipo === "medios" && estado.mediosRecuperados) return "abandonar";
  return tipo === "red" ? "reintentar-red" : "reintentar-medios";
}

/**
 * Fallos de manifiesto: `startLoad()` no lo vuelve a pedir y hls.js 1.7 no reintenta 4xx ni CORS,
 * así que el canal quedaba en «Conectando». Se declara la caída al momento.
 */
const FALLOS_DE_MANIFIESTO = new Set([
  "manifestLoadError",
  "manifestLoadTimeOut",
  "manifestParsingError",
]);

export function esFalloDeManifiesto(detalle: string | undefined): boolean {
  return detalle !== undefined && FALLOS_DE_MANIFIESTO.has(detalle);
}

async function montarHls(o: OpcionesMotor): Promise<MotorMontado> {
  const Hls = await cargarHls();
  if (o.cancelado()) return vacio();

  // Sin MSE, o en un WebKit con AirPlay, el HLS va nativo. Ver
  // `prefiereNativoPorAirplay`.
  if (!Hls.isSupported() || prefiereNativoPorAirplay(o.video)) {
    o.video.src = o.url;
    o.video.addEventListener("loadedmetadata", o.alPoderReproducir, { once: true });
    return vacio();
  }

  const calidad = resolverCalidad(o.settings.calidad, o.settings.calidadMaxima);
  const arranque = configArranqueParaCalidad(calidad);
  const hls = new Hls({
    enableWorker: o.settings.enableWorker,
    lowLatencyMode: o.settings.lowLatencyMode,
    /** Con escalón fijo, arranque arriba y sin capar por tamaño (si no, a media pantalla no sube a 1080). */
    startLevel: arranque.startLevel,
    capLevelToPlayerSize: arranque.capLevelToPlayerSize,
    /** Vivo inestable: reintentos con espera y búfer corto para no quedar lejos del directo. */
    fragLoadingMaxRetry: 4,
    levelLoadingMaxRetry: 3,
    fragLoadingRetryDelay: 800,
    levelLoadingRetryDelay: 1000,
    /** Plazos de directo (~24 s, bajo el vigía de 25 s): con los de serie, un minuto mirando el logo. */
    manifestLoadPolicy: {
      default: {
        maxTimeToFirstByteMs: 8000,
        maxLoadTimeMs: 12000,
        timeoutRetry: { maxNumRetry: 1, retryDelayMs: 0, maxRetryDelayMs: 0 },
        errorRetry: { maxNumRetry: 1, retryDelayMs: 1000, maxRetryDelayMs: 4000 },
      },
    },
    maxBufferLength: 20,
    maxMaxBufferLength: arranque.maxMaxBufferLength,
    maxBufferSize: 60 * 1000 * 1000,
    liveSyncDurationCount: 3,
    abrEwmaFastLive: 3,
    abrEwmaSlowLive: 9,
    abrBandWidthFactor: 0.8,
    backBufferLength: 30,
  });

  /** Aquí abandonar es declarar la señal caída. */
  const recuperacion: EstadoRecuperacion = { intentos: 0, mediosRecuperados: false };
  hls.on(Hls.Events.ERROR, (_evento, datos) => {
    if (!datos.fatal || o.cancelado()) return;
    // Sin manifiesto no hay nada que `startLoad()` pueda reanudar: caída ya.
    // Ver `esFalloDeManifiesto`.
    if (esFalloDeManifiesto(datos.details)) {
      o.alFallar();
      return;
    }
    const plan = planAnteErrorFatal(
      recuperacion,
      datos.type === Hls.ErrorTypes.NETWORK_ERROR
        ? "red"
        : datos.type === Hls.ErrorTypes.MEDIA_ERROR
          ? "medios"
          : "otro",
    );
    if (plan === "abandonar") {
      o.alFallar();
      return;
    }
    recuperacion.intentos++;
    if (plan === "reintentar-medios") {
      recuperacion.mediosRecuperados = true;
      hls.recoverMediaError();
    } else {
      hls.startLoad();
    }
  });
  hls.on(Hls.Events.MANIFEST_PARSED, () => {
    // El manifiesto ya trae los niveles: se aplica el escalón antes del primer
    // `play()` para no enseñar un segundo en 1080 cuando se pidió 480p.
    try {
      fijarCalidad(
        hls as unknown as Parameters<typeof fijarCalidad>[0],
        calidad,
      );
    } catch {
      /* limitar es un extra: nunca puede tumbar el arranque */
    }
    o.alPoderReproducir();
  });
  hls.loadSource(o.url);
  hls.attachMedia(o.video);

  return { hls, mpegts: null };
}

async function montarMpegts(o: OpcionesMotor): Promise<MotorMontado> {
  const mpegts = await cargarMpegts();
  if (o.cancelado()) return vacio();

  if (!mpegts.isSupported()) return montarNativo(o);

  const reproductor = mpegts.createPlayer(
    { type: o.clase === "flv" ? "flv" : "mpegts", url: o.url, isLive: true },
    {
      enableWorker: o.settings.enableWorker,
      liveBufferLatencyChasing: o.settings.liveBufferLatencyChasing,
    },
  );

  reproductor.on(mpegts.Events.ERROR, o.alFallar);
  reproductor.attachMediaElement(o.video);
  reproductor.load();
  o.alPoderReproducir();

  return { hls: null, mpegts: reproductor };
}

/** Sin librería: el `<video>` se apaña solo con un .mp4 o un .webm. */
function montarNativo(o: OpcionesMotor): MotorMontado {
  o.video.src = o.url;
  o.alPoderReproducir();
  return vacio();
}

function vacio(): MotorMontado {
  return { hls: null, mpegts: null };
}
