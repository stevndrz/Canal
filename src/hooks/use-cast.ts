"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  describirErrorCast,
  emisionTrasEstado,
  esCancelacion,
  esHls,
  formatoHls,
  tipoDeContenido,
  type EstadoCast,
} from "@/lib/reproduccion/cast";

/** API privada de WebKit para AirPlay, que no está en lib.dom. */
declare global {
  interface Window {
    WebKitPlaybackTargetAvailabilityEvent?: unknown;
  }
}

/**
 * Transmitir a una tele: Google Cast (manda la URL, sirve con hls.js), AirPlay o Remote
 * Playback. Sin ninguna, `null` y el botón no se pinta.
 */

const CAST_SDK_URL = "https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1";
// Receptor multimedia por defecto de Google: reproduce HLS/MP4 sin registrar app.
const DEFAULT_RECEIVER_APP_ID = "CC1AD845";

export type CastMethod = "gcast" | "airplay" | "remote";

/** Un subtítulo que puede viajar hasta el receptor de Google Cast. */
export interface SubtituloCast {
  url: string;
  label: string;
  /** Código BCP 47, ej. "es". */
  lang: string;
  porDefecto?: boolean;
}

/** Declarar las pistas no basta: esto elige cuál se ve. Si falla, no se corta la emisión. */
function activarSubtituloEnReceptor(
  sesionMedia: CastMediaDelReceptor | null | undefined,
  trackId: number | null,
): void {
  const globals = window as unknown as CastGlobals;
  const media = globals.chrome?.cast?.media;
  if (!media || !sesionMedia?.editTracksInfo) return;
  try {
    sesionMedia.editTracksInfo(
      new media.EditTracksInfoRequest({ activeTrackIds: trackId == null ? [] : [trackId] }),
      () => {},
      () => console.warn("El receptor rechazó la pista de subtítulos"),
    );
  } catch {
    // Receptor sin soporte de pistas de texto: no rompe nada visible.
  }
}

interface CastGlobals {
  cast?: {
    framework?: {
      CastContext: { getInstance(): CastContext };
      CastContextEventType: { CAST_STATE_CHANGED: string };
      CastState: { NO_DEVICES_AVAILABLE: string; CONNECTED: string };
    };
  };
  chrome?: {
    cast?: {
      AutoJoinPolicy: { ORIGIN_SCOPED: string };
      media: CastMediaApi;
    };
  };
  __onGCastApiAvailable?: (isAvailable: boolean) => void;
}

/** El espacio de nombres `chrome.cast.media`, solo con lo que se usa aquí. */
interface CastMediaApi {
  MediaInfo: new (contentId: string, contentType: string) => MediaInfo;
  LoadRequest: new (mediaInfo: MediaInfo) => LoadRequest;
  StreamType: { LIVE: string; BUFFERED: string };
  Track: new (trackId: number, type: string) => CastTrack;
  TrackType: { TEXT: string };
  TextTrackType: { SUBTITLES: string };
  EditTracksInfoRequest: new (info: { activeTrackIds?: number[] }) => CastEditTracksInfo;
  /** Metadatos con forma; un objeto suelto no la tiene. */
  GenericMediaMetadata?: new () => CastMetadata;
  /** Enums de HLS; no están en SDK viejos, de ahí el `?`. Ver `formatoHls` en `lib/reproduccion/cast.ts`. */
  HlsSegmentFormat?: Record<string, string>;
  HlsVideoSegmentFormat?: Record<string, string>;
}

interface MediaInfo {
  contentType: string;
  streamType?: string;
  metadata?: unknown;
  /** Pistas de texto declaradas antes de `loadMedia`; sin ellas el receptor no ofrece subtítulos. */
  tracks?: CastTrack[];
  /** Contenedor de los fragmentos HLS. Ver `formatoHls` en `lib/reproduccion/cast.ts`. */
  hlsSegmentFormat?: string;
  hlsVideoSegmentFormat?: string;
}
/** Metadatos con `metadataType`, que es lo que el receptor sabe leer. */
interface CastMetadata {
  title?: string;
}
interface LoadRequest {
  media: MediaInfo;
}
/** Pista de subtítulo tal y como la quiere el receptor. */
interface CastTrack {
  trackContentId?: string;
  trackContentType?: string;
  name?: string;
  language?: string;
  subtype?: string;
}
interface CastEditTracksInfo {
  activeTrackIds?: number[];
}
/** La reproducción concreta dentro de la sesión; es quien activa las pistas. */
interface CastMediaDelReceptor {
  editTracksInfo(request: CastEditTracksInfo, ok: () => void, fallo: (error: unknown) => void): void;
}
interface CastSession {
  loadMedia(request: LoadRequest): Promise<void>;
  /** `true` detiene también la reproducción en el receptor. */
  endSession(stopCasting: boolean): void;
  getMediaSession(): CastMediaDelReceptor | null;
}
interface CastContext {
  setOptions(options: { receiverApplicationId: string; autoJoinPolicy: string }): void;
  requestSession(): Promise<void>;
  getCurrentSession(): CastSession | null;
  getCastState(): string;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

interface VideoWithAirplay extends HTMLVideoElement {
  webkitShowPlaybackTargetPicker?: () => void;
  /** `true` mientras la imagen va a un AirPlay. WebKit lo mantiene al día. */
  webkitCurrentPlaybackTargetIsWireless?: boolean;
}

let castSdkPromise: Promise<boolean> | null = null;

/**
 * Carga el SDK de Google Cast una sola vez. Resuelve false si no está disponible; si fue por la
 * red no se recuerda, y el siguiente reproductor lo vuelve a intentar.
 */
function loadCastSdk(): Promise<boolean> {
  if (castSdkPromise) return castSdkPromise;

  castSdkPromise = new Promise<boolean>((resolve) => {
    const globals = window as unknown as CastGlobals;
    if (globals.cast?.framework) {
      resolve(true);
      return;
    }
    // El SDK solo existe en navegadores basados en Chromium.
    if (!("chrome" in window)) {
      resolve(false);
      return;
    }

    /** Chromecast exige origen seguro; se avisa porque el síntoma parece de red y es el protocolo. */
    if (!window.isSecureContext) {
      console.warn(
        "Chromecast necesita https (o localhost). Abierta por http, esta página no podrá transmitir.",
      );
      resolve(false);
      return;
    }

    const sinSdk = () => {
      castSdkPromise = null;
      resolve(false);
    };
    const timeout = setTimeout(sinSdk, 8000);
    globals.__onGCastApiAvailable = (isAvailable: boolean) => {
      clearTimeout(timeout);
      resolve(Boolean(isAvailable));
    };

    // La vez anterior pudo agotar el plazo y seguir bajando: se espera a esa, no se pide otra.
    if (document.querySelector(`script[src="${CAST_SDK_URL}"]`)) return;

    const script = document.createElement("script");
    script.src = CAST_SDK_URL;
    script.async = true;
    script.onerror = () => {
      clearTimeout(timeout);
      script.remove();
      sinSdk();
    };
    document.head.appendChild(script);
  });

  return castSdkPromise;
}

/** Mientras la sesión exista, `requestSession()` no vuelve a abrir el selector: un fallo mataba el botón. */
function discardSession(context: CastContext): void {
  try {
    context.getCurrentSession()?.endSession(true);
  } catch {
    // Ya estaba cerrada; da igual, el objetivo es que no quede ninguna viva.
  }
}

/** Identidad estable para los canales que no traen subtítulos. */
const SIN_SUBTITULOS: SubtituloCast[] = [];

export function useCast(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  streamUrl: string,
  channelName: string,
  opciones: {
    /** El directo no se puede buscar en el receptor; una peli sí. */
    enVivo?: boolean;
    /** Subtítulos que viajan declarados en el `MediaInfo` del receptor. */
    subtitulos?: SubtituloCast[];
    /** Cuál está elegido en nuestra UI; si no hay, el marcado por defecto. */
    subtituloActivo?: number | null;
  } = {},
) {
  const { enVivo = true, subtitulos = SIN_SUBTITULOS, subtituloActivo = null } = opciones;
  const [method, setMethod] = useState<CastMethod | null>(null);
  const [isCasting, setIsCasting] = useState(false);
  /** Último fallo, en texto para la persona que está delante de la tele. */
  const [error, setError] = useState<string | null>(null);
  const contextRef = useRef<CastContext | null>(null);
  /** Si el vídeo ya estaba silenciado antes de transmitir, se respeta al volver. */
  const wasMutedRef = useRef(false);

  // AirPlay: Safari avisa por evento cuándo hay un dispositivo al alcance.
  useEffect(() => {
    const video = videoRef.current as VideoWithAirplay | null;
    if (!video) return;

    // Solo con las dos APIs de AirPlay se ofrece el botón; en Chrome no hay ninguna.
    const conoceAirplay =
      typeof window.WebKitPlaybackTargetAvailabilityEvent !== "undefined" &&
      typeof video.webkitShowPlaybackTargetPicker === "function";
    if (!conoceAirplay) return;

    const handleAvailability = (event: Event) => {
      const available = (event as Event & { availability?: string }).availability === "available";
      setMethod((current) => (available ? "airplay" : current === "airplay" ? null : current));
    };

    /** Si la imagen va de verdad a un AirPlay: sin esto `isCasting` no se movía y no había cómo cortar. */
    const handleWireless = () => setIsCasting(Boolean(video.webkitCurrentPlaybackTargetIsWireless));

    video.addEventListener("webkitplaybacktargetavailabilitychanged", handleAvailability);
    video.addEventListener("webkitcurrentplaybacktargetiswirelesschanged", handleWireless);
    handleWireless();
    // Algunos WebKit no emiten el evento hasta que hay media; ofrecerlo igual es
    // preferible a esconder el botón en un iPhone que sí tiene AirPlay.
    setMethod((current) => current ?? "airplay");

    return () => {
      video.removeEventListener("webkitplaybacktargetavailabilitychanged", handleAvailability);
      video.removeEventListener("webkitcurrentplaybacktargetiswirelesschanged", handleWireless);
    };
  }, [videoRef]);

  // Google Cast.
  useEffect(() => {
    let cancelled = false;
    /** El `CastContext` es de toda la página: sin esto, cada reproductor abierto dejaba un oyente para siempre. */
    let dejarDeOir = () => {};

    loadCastSdk().then((available) => {
      if (cancelled || !available) return;
      const globals = window as unknown as CastGlobals;
      const framework = globals.cast?.framework;
      const chromeCast = globals.chrome?.cast;
      if (!framework || !chromeCast) return;

      try {
        const context = framework.CastContext.getInstance();
        context.setOptions({
          receiverApplicationId: DEFAULT_RECEIVER_APP_ID,
          autoJoinPolicy: chromeCast.AutoJoinPolicy.ORIGIN_SCOPED,
        });
        contextRef.current = context;

        const syncState = () => {
          const state = context.getCastState();
          const sinPantallas = state === framework.CastState.NO_DEVICES_AVAILABLE;
          setMethod((current) => (sinPantallas ? (current === "gcast" ? null : current) : "gcast"));

          // Aquí **solo se apaga**; encenderlo es cosa de `loadMedia`. El
          // porqué, con el fallo que provocaba, está en `emisionTrasEstado`.
          const estado: EstadoCast = sinPantallas
            ? "sin-pantallas"
            : state === framework.CastState.CONNECTED
              ? "conectado"
              : "no-conectado";
          setIsCasting((emitiendo) => emisionTrasEstado(emitiendo, estado));
        };
        syncState();
        const cambioDeEstado = framework.CastContextEventType.CAST_STATE_CHANGED;
        context.addEventListener(cambioDeEstado, syncState);
        dejarDeOir = () => context.removeEventListener(cambioDeEstado, syncState);
      } catch (error) {
        console.warn("No se pudo inicializar Google Cast:", error);
      }
    });

    return () => {
      cancelled = true;
      dejarDeOir();
    };
  }, []);

  // Remote Playback API como respaldo genérico.
  useEffect(() => {
    const video = videoRef.current;
    if (!video?.remote || typeof video.remote.watchAvailability !== "function") return;

    let cancelId: number | undefined;
    video.remote
      .watchAvailability((available) => {
        setMethod((current) => (available ? current ?? "remote" : current === "remote" ? null : current));
      })
      .then((id) => {
        cancelId = id;
      })
      .catch(() => {
        // Algunos navegadores lo rechazan si el media usa MSE: no es un error real.
      });

    // Igual que en AirPlay: sin escuchar la conexión, `isCasting` no se movía
    // nunca por esta vía y el botón no daba ninguna señal de estar emitiendo.
    const alConectar = () => setIsCasting(true);
    const alDesconectar = () => setIsCasting(false);
    video.remote.addEventListener("connect", alConectar);
    video.remote.addEventListener("disconnect", alDesconectar);
    setIsCasting(video.remote.state === "connected");

    return () => {
      if (cancelId !== undefined) video.remote?.cancelWatchAvailability(cancelId).catch(() => {});
      video.remote?.removeEventListener("connect", alConectar);
      video.remote?.removeEventListener("disconnect", alDesconectar);
    };
  }, [videoRef, streamUrl]);

  /** Devuelve el sonido al teléfono al dejar de transmitir, respetando el silencio previo. */
  const restoreLocalAudio = useCallback(
    (video: HTMLVideoElement | null) => {
      if (video) video.muted = wasMutedRef.current;
    },
    []
  );

  const startCasting = useCallback(async () => {
    const video = videoRef.current as VideoWithAirplay | null;
    setError(null);

    if (method === "gcast" && contextRef.current) {
      const globals = window as unknown as CastGlobals;
      const media = globals.chrome?.cast?.media;
      if (!media) return;

      const context = contextRef.current;
      let session: CastSession | null = null;

      try {
        // Se pide sesión solo si no hay ninguna; si la hay se reutiliza para no
        // volver a preguntar la pantalla en cada canal.
        if (!context.getCurrentSession()) await context.requestSession();
        session = context.getCurrentSession();
        if (!session) return;
      } catch (error) {
        // Cerrar el selector no es un fallo: no hay nada que avisar.
        if (esCancelacion(error)) return;
        // Una sesión a medias impediría volver a abrir el selector.
        discardSession(context);
        setIsCasting(false);
        /** El código del SDK distingue la causa: casi siempre es que teléfono y Chromecast no se ven en la red. */
        setError(
          `No se pudo conectar con la pantalla. ${describirErrorCast(error)} ` +
            "Suele ser que el teléfono y el Chromecast no se ven en la red: mira que estén en la " +
            "misma wifi (no en la de invitados), que el teléfono no tenga una VPN activa y que el " +
            "router no tenga activado el aislamiento de clientes.",
        );
        return;
      }

      try {
        const contentType = tipoDeContenido(streamUrl);
        const mediaInfo = new media.MediaInfo(streamUrl, contentType);
        // El directo es LIVE; una peli o serie va BUFFERED para que el mando
        // pueda buscar dentro de ella desde el receptor.
        mediaInfo.streamType = enVivo ? media.StreamType.LIVE : media.StreamType.BUFFERED;
        // Con HLS hay que decirle el contenedor de los fragmentos o no carga.
        if (esHls(contentType)) {
          const formato = formatoHls(media.HlsSegmentFormat, media.HlsVideoSegmentFormat);
          mediaInfo.hlsSegmentFormat = formato.segmento;
          mediaInfo.hlsVideoSegmentFormat = formato.video;
        }
        /** Metadatos con `metadataType`: el receptor descarta lo que no reconoce y el título no salía. */
        if (media.GenericMediaMetadata) {
          const metadatos = new media.GenericMediaMetadata();
          metadatos.title = channelName;
          mediaInfo.metadata = metadatos;
        } else {
          mediaInfo.metadata = { title: channelName };
        }
        /** Subtítulos como pistas del `MediaInfo`, o el receptor los pierde; luego se activa la elegida. */
        if (subtitulos.length > 0) {
          mediaInfo.tracks = subtitulos.map((subtitulo, indice) => {
            const pista = new media.Track(indice + 1, media.TrackType.TEXT);
            pista.trackContentId = subtitulo.url;
            pista.trackContentType = "text/vtt";
            pista.name = subtitulo.label;
            pista.language = subtitulo.lang || undefined;
            pista.subtype = media.TextTrackType.SUBTITLES;
            return pista;
          });
        }
        await session.loadMedia(new media.LoadRequest(mediaInfo));
        // Solo AQUÍ se enciende: hay medio cargado en el receptor. Ver la nota
        // de `syncState`, que es quien lo apaga.
        setIsCasting(true);
        const elegido =
          subtituloActivo ?? subtitulos.findIndex((subtitulo) => subtitulo.porDefecto);
        activarSubtituloEnReceptor(session.getMediaSession(), elegido >= 0 ? elegido + 1 : null);
        // El receptor toma el audio: silenciamos el local para no oír doble.
        if (video) {
          wasMutedRef.current = video.muted;
          video.muted = true;
        }
      } catch (error) {
        // Si `loadMedia` falla la sesión queda abierta y el selector no vuelve a salir: se cierra.
        discardSession(context);
        restoreLocalAudio(video);
        // Si no, el botón seguiría en «Dejar de transmitir» sin haber transmitido.
        setIsCasting(false);
        console.warn("No se pudo transmitir con Google Cast:", error);
        setError(describirErrorCast(error));
      }
      return;
    }

    if (method === "airplay" && video?.webkitShowPlaybackTargetPicker) {
      video.webkitShowPlaybackTargetPicker();
      return;
    }

    if (method === "remote" && video?.remote) {
      try {
        await video.remote.prompt();
      } catch {
        // El usuario cerró el selector: no hay nada que reportar.
      }
    }
  }, [method, streamUrl, channelName, videoRef, restoreLocalAudio, enVivo, subtitulos, subtituloActivo]);

  /** Cambiar de subtítulo mientras se emite también llega al receptor. */
  useEffect(() => {
    if (!isCasting || method !== "gcast" || !contextRef.current) return;
    const elegido = subtituloActivo ?? subtitulos.findIndex((subtitulo) => subtitulo.porDefecto);
    activarSubtituloEnReceptor(
      contextRef.current.getCurrentSession()?.getMediaSession(),
      elegido >= 0 ? elegido + 1 : null,
    );
  }, [isCasting, method, subtituloActivo, subtitulos]);

  /** Cortar la transmisión y recuperar el vídeo en el teléfono. */
  const stopCasting = useCallback(() => {
    setError(null);
    const video = videoRef.current as VideoWithAirplay | null;

    // AirPlay y Remote Playback se cortan desde el selector de pantalla, no cerrando una sesión nuestra.
    if (method === "airplay") {
      video?.webkitShowPlaybackTargetPicker?.();
      return;
    }
    if (method === "remote" && video?.remote) {
      void video.remote.prompt().catch(() => {});
      return;
    }

    if (contextRef.current) discardSession(contextRef.current);
    restoreLocalAudio(video);
    setIsCasting(false);
  }, [method, restoreLocalAudio, videoRef]);

  // Si la transmisión termina por fuera (se apaga la TV, alguien la corta desde
  // otro móvil), hay que devolver el sonido igualmente.
  useEffect(() => {
    if (!isCasting) restoreLocalAudio(videoRef.current);
  }, [isCasting, restoreLocalAudio, videoRef]);

  return {
    /** Qué vía hay disponible: la UI la usa para pintar el botón que toca. */
    castMethod: method,
    isCasting,
    startCasting,
    stopCasting,
    castError: error,
    dismissCastError: useCallback(() => setError(null), []),
  };
}
