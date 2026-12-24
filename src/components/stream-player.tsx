"use client";

import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Play, RefreshCw, SkipForward } from "lucide-react";
import { LogoCanal } from "@/components/player/info-vivo";
import {
  claseDeEmision,
  fijarCalidad,
  montarMotor,
  resolverCalidad,
  type MotorMontado,
} from "@/lib/reproduccion/motor";
import { vigilarCorte } from "@/lib/reproduccion/vigia-corte";
import { marcarInicio, registrarArranque, registrarAtasco, registrarFallo } from "@/lib/reproduccion/metricas";
import { ensancheDeImagen } from "@/lib/fuentes-oficiales";
import { accionDeTecla } from "@/lib/teclas-mando";
import type { Channel, PlaybackSettings } from "@/lib/types";
import { DEFAULT_PLAYBACK } from "@/lib/types";

/** El chrome lo dibuja quien lo monta: aquí solo el `<video>` y un handle imperativo. */

export interface StreamPlayerHandle {
  togglePlay: () => void;
  toggleMute: () => void;
  retry: () => void;
  requestFullscreen: () => void;
  video: () => HTMLVideoElement | null;
}

export interface StreamPlayerState {
  /**
   * La intención de ver, no `video.paused`: un directo tarda en resolver `play()` y el botón
   * debe decir ⏸ mientras. Tras el primer fotograma mandan los eventos del `<video>`.
   */
  isPlaying: boolean;
  isMuted: boolean;
  streamError: boolean;
  needsUserGesture: boolean;
  /** Sin primer fotograma todavía en este canal: el aviso «Conectando». */
  conectando?: boolean;
  /** Lo que se reproduce de verdad, sin estimar: la resolución del `<video>`, el bitrate solo con hls.js. */
  ancho?: number;
  alto?: number;
  /** Bits por segundo de la pista activa. Solo con hls.js. */
  bitrate?: number;
  /** Se quedó sin búfer a mitad de emisión (eventos `waiting`). */
  buffering?: boolean;
  /** Cortes acumulados desde que se sintonizó. */
  stalls?: number;
  /** Fotogramas perdidos que reporta el propio `<video>`. */
  dropped?: number;
  /** Tiempo hasta el primer fotograma, en ms. */
  ttffMs?: number;
}

interface StreamPlayerProps {
  channel: Channel;
  settings?: PlaybackSettings;
  /** El padre refleja play/mute/error en su propio chrome. */
  onStateChange?: (state: StreamPlayerState) => void;
  /** Saltar al siguiente desde «Sin señal», para quien no sabe que ⏭ existe. */
  onSiguiente?: () => void;
  className?: string;
}

/** Cuánto se espera al primer fotograma antes de dar el canal por caído. */
const VIGIA_MS = 25_000;
/** A partir de aquí el aviso admite que tarda, para que nadie crea que se colgó. */
const TARDA_MS = 8_000;
/** Tras «Toca para ver», el segundo toque de un doble toque no pausa lo que se acaba de arrancar. */
const GRACIA_TRAS_TOQUE_MS = 400;

/** ¿Lo rechazó un `pause()` o un `load()` (un toque, un zapeo)? Eso no es un fallo. */
function esInterrupcion(error: unknown): boolean {
  return (error as { name?: string } | null)?.name === "AbortError";
}

/**
 * Foco en el botón del aviso solo con mando (con dedo era un anillo que nadie pidió),
 * y sin robarlo si ya está en otra parte o en la guía.
 */
function enfocarConMando(boton: HTMLElement | null): void {
  if (!boton) return;
  const raiz = document.documentElement;
  if (raiz.dataset.pantalla !== "tv" && raiz.dataset.input !== "dpad") return;
  const activo = document.activeElement as HTMLElement | null;
  const reproductor = boton.closest(".live-card, .reproductor-completo");
  // La guía marca la fila por estado, así que activeElement puede seguir en el body.
  if (reproductor?.querySelector(".guia-tv")) return;
  const libre =
    !activo ||
    activo === document.body ||
    (reproductor?.contains(activo) && !activo.closest(".guia-tv"));
  if (libre) boton.focus();
}

/**
 * Devolver el sonido: con `userActivation` se pregunta; sin él (Tizen 4 y 5) se prueba y,
 * si el navegador pausa, se vuelve a silenciar. Mejor sin sonido que sin imagen.
 */
function recuperarSonido(
  video: HTMLVideoElement,
  quiereSonido: boolean,
  vivo: () => boolean,
  setIsMuted: (mudo: boolean) => void,
): void {
  if (!quiereSonido || !video.muted) return;

  const activacion = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } })
    .userActivation;
  if (activacion && !activacion.hasBeenActive) return;

  video.muted = false;
  setIsMuted(false);
  if (activacion) return;

  window.setTimeout(() => {
    if (!vivo() || !video.paused) return;
    video.muted = true;
    setIsMuted(true);
    void video.play().catch(() => {});
  }, 400);
}

const StreamPlayer = memo(
  forwardRef<StreamPlayerHandle, StreamPlayerProps>(function StreamPlayer(
    { channel, settings = DEFAULT_PLAYBACK, onStateChange, onSiguiente, className = "" },
    ref,
  ) {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    // Tipos desde `MotorMontado` para no nombrar aquí librerías que no se usan directamente.
    const hlsRef = useRef<MotorMontado["hls"]>(null);
    const mpegtsRef = useRef<MotorMontado["mpegts"]>(null);
    /** Telemetría fuera de React: no pinta nada, son marcas de tiempo para un evento. */
    const inicioSintonia = useRef(0);
    const arranqueAvisado = useRef(false);
    const yaArrancoEmision = useRef(false);
    const atascoDesde = useRef<number | null>(null);
    const [isMuted, setIsMuted] = useState(false);
    const [isPlaying, setIsPlaying] = useState(true);
    const [streamError, setStreamError] = useState(false);
    const [needsUserGesture, setNeedsUserGesture] = useState(false);
    const [retryCount, setRetryCount] = useState(0);
    /** Sin aviso entre pulsar y el primer fotograma, la gente pulsaba OK cuatro veces. */
    const [sintonizando, setSintonizando] = useState(true);
    /** Pasaron `TARDA_MS` sin imagen: el texto del aviso lo reconoce. */
    const [tarda, setTarda] = useState(false);
    /** Copia para el vigía, que vive en un temporizador: esperando un toque no es un canal caído. */
    const gestoPendiente = useRef(false);
    useEffect(() => {
      gestoPendiente.current = needsUserGesture;
    }, [needsUserGesture]);
    /** Copia de `streamError` para `togglePlay`, que es estable. */
    const hayError = useRef(false);
    useEffect(() => {
      hayError.current = streamError;
    }, [streamError]);
    /** Cuándo se pulsó «Toca para ver». Ver `GRACIA_TRAS_TOQUE_MS`. */
    const ultimoToque = useRef(0);
    /** Junto porque llega junto: tres `setState` serían tres renders. */
    const [emision, setEmision] = useState<{
      ancho?: number;
      alto?: number;
      bitrate?: number;
      buffering?: boolean;
      stalls?: number;
      dropped?: number;
      ttffMs?: number;
    }>({});

    const streamUrl = channel.streamUrl;
    const respaldoUrl = channel.streamUrlBackup;
    /** Si la fuente principal falla se prueba el respaldo una vez antes de «Sin señal». */
    const [usandoRespaldo, setUsandoRespaldo] = useState(false);
    useEffect(() => {
      setUsandoRespaldo(false);
    }, [channel.id, streamUrl]);
    const usandoRespaldoRef = useRef(false);
    useEffect(() => {
      usandoRespaldoRef.current = usandoRespaldo;
    }, [usandoRespaldo]);
    useEffect(() => {
      usandoRespaldoRef.current = false;
    }, [channel.id, streamUrl]);
    const urlEfectiva = usandoRespaldo && respaldoUrl ? respaldoUrl : streamUrl;
    const ensanche = ensancheDeImagen(urlEfectiva, emision.ancho, emision.alto);

    /**
     * Pausa al ocultarse (como en `native-player.tsx`): `<Activity>` no para el `<video>` y
     * el canal sonaba bajo la película. La limpieza completa sigue en el efecto de abajo.
     */
    useLayoutEffect(() => {
      const video = videoRef.current;
      return () => {
        video?.pause();
      };
    }, []);

    /** Por `ref`: como dependencia del efecto, pulsar silencio rearrancaba el canal entero. */
    const quiereSonido = useRef(settings.startUnmuted);
    useEffect(() => {
      quiereSonido.current = settings.startUnmuted;
    }, [settings.startUnmuted]);

    /** Por `ref`, como el sonido: solo se lee al construir hls.js. En caliente, `fijarCalidad`. */
    const calidadArranque = useRef(resolverCalidad(settings.calidad, settings.calidadMaxima));
    useEffect(() => {
      calidadArranque.current = resolverCalidad(settings.calidad, settings.calidadMaxima);
    }, [settings.calidad, settings.calidadMaxima]);

    const reconectado = useRef(false);
    useEffect(() => {
      reconectado.current = false;
    }, [channel.id, streamUrl]);

    const handleRetry = useCallback(() => {
      reconectado.current = false;
      setUsandoRespaldo(false);
      usandoRespaldoRef.current = false;
      setRetryCount((n) => n + 1);
    }, []);

    // Al volver la red solo se reabre una señal fallida, nunca una pausa voluntaria.
    useEffect(() => {
      if (!streamError) return;
      window.addEventListener("online", handleRetry);
      return () => window.removeEventListener("online", handleRetry);
    }, [streamError, handleRetry]);

    /**
     * El callback en una `ref`: como dependencia, un padre con función en línea abría un
     * bucle de render que dejaba las transiciones (`<Link>`) sin confirmarse nunca.
     */
    const avisar = useRef(onStateChange);
    useEffect(() => {
      avisar.current = onStateChange;
    });

    useEffect(() => {
      avisar.current?.({
        isPlaying,
        isMuted,
        streamError,
        needsUserGesture,
        // Sin señal ya no es «conectando», aunque no haya llegado imagen.
        conectando: sintonizando && !streamError,
        ...emision,
      });
    }, [isPlaying, isMuted, streamError, needsUserGesture, sintonizando, emision]);

    useEffect(() => {
      const video = videoRef.current;
      if (!video) return;

      let cancelled = false;
      const inicio = typeof performance !== "undefined" ? performance.now() : Date.now();
      setStreamError(false);
      setNeedsUserGesture(false);
      gestoPendiente.current = false;
      setSintonizando(true);
      setTarda(false);
      // Al zapear la intención es ver: si no, quedaba el `false` de una pausa anterior.
      setIsPlaying(true);
      inicioSintonia.current = marcarInicio();
      arranqueAvisado.current = false;
      yaArrancoEmision.current = false;
      atascoDesde.current = null;
      // La emisión anterior no dice nada de la nueva: dejar puesta su
      // resolución enseñaría 1080p mientras arranca un canal que es 480p.
      setEmision({});
      /** Siempre en silencio: es lo único que todos los navegadores permiten sin gesto. El sonido viene después. */
      video.muted = true;
      setIsMuted(true);

      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      if (mpegtsRef.current) {
        mpegtsRef.current.destroy();
        mpegtsRef.current = null;
      }
      video.removeAttribute("src");
      video.load();

      const tryPlay = () => {
        if (cancelled) return;
        video
          .play()
          .then(() => {
            if (cancelled) return;
            setIsPlaying(true);
            recuperarSonido(video, quiereSonido.current, () => !cancelled, setIsMuted);
          })
          .catch((error: unknown) => {
            if (cancelled) return;
            // Un `pause()`/`load()` interrumpió el `play()`: no es un bloqueo y no lleva «Toca para ver».
            if (esInterrupcion(error)) return;
            // Ni en silencio se puede (Safari con ahorro de batería, por
            // ejemplo): el aviso es lo único que queda.
            gestoPendiente.current = true;
            setNeedsUserGesture(true);
            setIsPlaying(false);
          });
      };

      // El motor y el elemento de vídeo pueden avisar del mismo fallo.
      let resuelto = false;
      const handleFatalError = () => {
        if (cancelled || resuelto) return;
        resuelto = true;
        // Con respaldo sin probar, se cambia de fuente en silencio en vez de
        // declarar la señal caída: el efecto se vuelve a montar con la otra URL.
        if (respaldoUrl && !usandoRespaldoRef.current) {
          usandoRespaldoRef.current = true;
          setUsandoRespaldo(true);
          return;
        }
        setStreamError(true);
        // Sin señal no hay nada que pausar: el botón principal pasa a ▶, y
        // pulsarlo reintenta (ver `togglePlay`). Antes seguía diciendo ⏸.
        setIsPlaying(false);
        registrarFallo(clase, "canal");
      };

      const clase =
        settings.engine === "hls"
          ? "hls"
          : settings.engine === "mpegts"
            ? "mpegts"
            : claseDeEmision(urlEfectiva);

      // El motor se monta aparte: qué librería reproduce cada enlace es una
      // decisión propia, no parte del ciclo de vida de este componente.
      void montarMotor({
        video,
        url: urlEfectiva,
        clase,
        // Campo a campo, para que un ajuste que no le incumbe no reinicie la emisión.
        settings: {
          enableWorker: settings.enableWorker,
          lowLatencyMode: settings.lowLatencyMode,
          liveBufferLatencyChasing: settings.liveBufferLatencyChasing,
          // Ya resuelta arriba (incluye la migración del ajuste viejo): se pasa
          // cerrada para que el efecto no dependa de los dos campos.
          calidadMaxima: false,
          calidad: calidadArranque.current,
        },
        cancelado: () => cancelled,
        alPoderReproducir: tryPlay,
        alFallar: handleFatalError,
      }).then((motor) => {
        // Si se cambió de canal mientras cargaba la librería, se destruye: pelearía con el nuevo.
        if (cancelled) {
          motor.hls?.destroy();
          motor.mpegts?.destroy();
          return;
        }
        hlsRef.current = motor.hls;
        mpegtsRef.current = motor.mpegts;

        /** El bitrate solo lo sabe hls.js; lectura defensiva porque no está en el tipo público. */
        const hls = motor.hls as unknown as {
          levels?: { bitrate?: number }[];
          currentLevel?: number;
          on?: (evento: string, manejador: () => void) => void;
        } | null;
        if (!hls?.on) return;

        const leerBitrate = () => {
          if (cancelled) return;
          const nivel = hls.levels?.[hls.currentLevel ?? -1];
          if (nivel?.bitrate) setEmision((actual) => ({ ...actual, bitrate: nivel.bitrate }));
        };
        // `hlsLevelSwitched` es el nombre del evento en el bus de hls.js.
        hls.on("hlsLevelSwitched", leerBitrate);
        leerBitrate();
      });

      const handleNativeError = () => handleFatalError();
      video.addEventListener("error", handleNativeError);

      /** El vigía: el HLS nativo y mpegts.js pueden quedarse en «Conectando» sin avisar. */
      const vigia = window.setTimeout(() => {
        if (!cancelled && !yaArrancoEmision.current && !gestoPendiente.current) handleFatalError();
      }, VIGIA_MS);
      const avisoTarda = window.setTimeout(() => {
        if (!cancelled && !yaArrancoEmision.current) setTarda(true);
      }, TARDA_MS);

      /** El aviso se quita con imagen (`playing`, o `loadeddata` en teles que no lo disparan en silencio). */
      const leerCaidos = () => {
        try {
          const calidad = video.getVideoPlaybackQuality?.();
          return calidad?.droppedVideoFrames && calidad.droppedVideoFrames > 0
            ? calidad.droppedVideoFrames
            : undefined;
        } catch {
          return undefined;
        }
      };
      const yaSeVe = () => {
        const ahora = typeof performance !== "undefined" ? performance.now() : Date.now();
        const ttffMs = Math.max(0, Math.round(ahora - inicio));
        setSintonizando(false);
        // Con imagen en marcha el cartel de fallo ya no es verdad. Solo en marcha: Safari
        // bloqueado también dispara `loadeddata` con un fotograma congelado.
        if (!video.paused) setNeedsUserGesture(false);
        setEmision((actual) =>
          actual.ttffMs !== undefined
            ? actual
            : { ...actual, buffering: false, ttffMs, dropped: leerCaidos() },
        );
        if (!arranqueAvisado.current) {
          arranqueAvisado.current = true;
          registrarArranque(inicioSintonia.current, clase, "canal");
        }
        yaArrancoEmision.current = true;
      };

      /**
       * Cortes a mitad de emisión, solo `waiting` reproduciendo: `stalled` lo lanza WebKit con
       * el búfer lleno, y antes del primer fotograma es «Conectando».
       */
      const corte = vigilarCorte(() => {
        if (cancelled || resuelto || video.paused || gestoPendiente.current) return;
        // Preferir el respaldo. Sin otra fuente se permite una reconexión por sintonía.
        if ((respaldoUrl && !usandoRespaldo) || reconectado.current) {
          handleFatalError();
          return;
        }
        resuelto = true;
        reconectado.current = true;
        setRetryCount((n) => n + 1);
      });
      const alEsperar = () => {
        if (cancelled || video.paused || !yaArrancoEmision.current) return;
        setEmision((actual) => ({
          ...actual,
          buffering: true,
          stalls: (actual.stalls ?? 0) + 1,
        }));
        corte.esperar();
        if (atascoDesde.current === null) atascoDesde.current = marcarInicio();
      };
      const alSeguir = () => {
        corte.cancelar();
        if (cancelled) return;
        setEmision((actual) =>
          actual.buffering ? { ...actual, buffering: false, dropped: leerCaidos() ?? actual.dropped } : actual,
        );
        if (atascoDesde.current === null) return;
        registrarAtasco(atascoDesde.current, clase, "canal");
        atascoDesde.current = null;
      };

      /** Resolución del propio `<video>`: vale con cualquier motor; `resize` salta al cambiar de pista. */
      const medirImagen = () => {
        if (cancelled || !video.videoWidth) return;
        setEmision((actual) =>
          actual.ancho === video.videoWidth && actual.alto === video.videoHeight
            ? actual
            : { ...actual, ancho: video.videoWidth, alto: video.videoHeight },
        );
      };
      video.addEventListener("resize", medirImagen);
      video.addEventListener("loadedmetadata", medirImagen);
      video.addEventListener("playing", yaSeVe);
      video.addEventListener("loadeddata", yaSeVe);
      video.addEventListener("waiting", alEsperar);
      video.addEventListener("playing", alSeguir);

      /**
       * La pausa la decide también el `<video>` (iOS y Chrome pausan solos). Solo tras el
       * primer fotograma: el `pause()` de limpiar el canal anterior llega tarde.
       */
      const alReproducir = () => {
        if (!cancelled && yaArrancoEmision.current) setIsPlaying(true);
      };
      const alPausar = () => {
        corte.cancelar();
        if (cancelled || !yaArrancoEmision.current) return;
        setIsPlaying(false);
        setEmision((actual) => (actual.buffering ? { ...actual, buffering: false } : actual));
      };
      // Si el tiempo corre, no está cargando, diga lo que diga el último
      // `waiting`: hay navegadores que no mandan `playing` al reanudar.
      let ultimoInstante = -1;
      const alAvanzar = () => {
        if (video.currentTime === ultimoInstante) return;
        ultimoInstante = video.currentTime;
        alSeguir();
      };
      video.addEventListener("play", alReproducir);
      video.addEventListener("pause", alPausar);
      video.addEventListener("timeupdate", alAvanzar);

      return () => {
        cancelled = true;
        corte.cancelar();
        window.clearTimeout(vigia);
        window.clearTimeout(avisoTarda);
        video.removeEventListener("error", handleNativeError);
        video.removeEventListener("playing", yaSeVe);
        video.removeEventListener("loadeddata", yaSeVe);
        video.removeEventListener("waiting", alEsperar);
        video.removeEventListener("playing", alSeguir);
        video.removeEventListener("play", alReproducir);
        video.removeEventListener("pause", alPausar);
        video.removeEventListener("timeupdate", alAvanzar);
        video.removeEventListener("resize", medirImagen);
        video.removeEventListener("loadedmetadata", medirImagen);
        if (hlsRef.current) {
          hlsRef.current.destroy();
          hlsRef.current = null;
        }
        if (mpegtsRef.current) {
          mpegtsRef.current.destroy();
          mpegtsRef.current = null;
        }
        video.pause();
        video.removeAttribute("src");
        video.load();
      };
       
    }, [
      channel.id,
      streamUrl,
      respaldoUrl,
      urlEfectiva,
      usandoRespaldo,
      retryCount,
      settings.engine,
      settings.enableWorker,
      settings.lowLatencyMode,
      settings.liveBufferLatencyChasing,
      // Sin `startUnmuted` ni la calidad: van por `ref` y cambiarlos no debe cortar la emisión.
    ]);

    /** En marcha basta limitar el nivel máximo (`startLevel` ya no se puede cambiar). */
    useEffect(() => {
      const hls = hlsRef.current as unknown as Parameters<typeof fijarCalidad>[0] | null;
      if (!hls) return;
      try {
        fijarCalidad(hls, resolverCalidad(settings.calidad, settings.calidadMaxima));
      } catch {
        /* limitar es un extra: nunca tumba la emisión */
      }
    }, [settings.calidad, settings.calidadMaxima]);

    const togglePlay = useCallback(() => {
      const video = videoRef.current;
      if (!video) return;
      if (performance.now() - ultimoToque.current < GRACIA_TRAS_TOQUE_MS) return;
      // Con «Sin señal», ▶ es lo mismo que Reintentar: un `play()` sobre una
      // fuente muerta no haría nada visible.
      if (hayError.current) {
        handleRetry();
        return;
      }
      if (video.paused) {
        // ⏸ en el acto: un directo tarda segundos en resolver `play()`, y quien
        // sigue viendo ▶ vuelve a pulsar y lo pausa.
        setIsPlaying(true);
        video.play().catch((error: unknown) => {
          if (!esInterrupcion(error)) setIsPlaying(false);
        });
      } else {
        video.pause();
        setIsPlaying(false);
      }
    }, [handleRetry]);

    const toggleMute = useCallback(() => {
      const video = videoRef.current;
      if (!video) return;
      video.muted = !video.muted;
      setIsMuted(video.muted);
    }, []);

    /**
     * Volumen + también quita el silencio: lo primero que prueba cualquiera con la tele muda.
     * Una tecla física ya es un gesto (en Android la fabrica `MainActivity.kt`).
     */
    useEffect(() => {
      const onKeyDown = (event: KeyboardEvent) => {
        if (accionDeTecla(event) !== "subir-volumen") return;
        const video = videoRef.current;
        if (!video || !video.muted) return;
        video.muted = false;
        setIsMuted(false);
      };
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }, []);

    const requestFullscreen = useCallback(() => {
      const video = videoRef.current;
      if (!video) return;
      if (document.fullscreenElement) document.exitFullscreen();
      else video.requestFullscreen?.();
    }, []);

    /** Último recurso: se reintenta en silencio dentro del gesto, y el sonido después. */
    const handleEnableSound = useCallback(() => {
      const video = videoRef.current;
      if (!video) return;
      ultimoToque.current = performance.now();
      gestoPendiente.current = false;
      setNeedsUserGesture(false);
      setIsPlaying(true);
      video.muted = true;
      setIsMuted(true);
      video
        .play()
        .then(() => recuperarSonido(video, true, () => true, setIsMuted))
        .catch((error: unknown) => {
          // Lo paró otro toque: no es un fallo, y menos «Sin señal».
          if (esInterrupcion(error)) return;
          setIsPlaying(false);
          if ((error as { name?: string } | null)?.name === "NotAllowedError") {
            gestoPendiente.current = true;
            setNeedsUserGesture(true);
          } else {
            setStreamError(true);
          }
        });
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        togglePlay,
        toggleMute,
        retry: handleRetry,
        requestFullscreen,
        video: () => videoRef.current,
      }),
      [togglePlay, toggleMute, handleRetry, requestFullscreen],
    );

    return (
      <div className={`relative h-full w-full overflow-hidden bg-black ${className}`}>
        <video
          ref={videoRef}
          className="h-full w-full object-contain"
          playsInline
          autoPlay
          muted={isMuted}
          /* Transmitir: sin estos tres atributos Safari no ofrece AirPlay
             sobre este vídeo y algunas TVs rechazan el flujo .m3u8 por CORS. */
          crossOrigin="anonymous"
          x-webkit-airplay="allow"
          disableRemotePlayback={false}
          style={{
            objectFit: settings.ajusteImagen === "llenar" ? "cover" : "contain",
            // Canal 3 y 7 llegan 16:9 apretados en 3:2: ensanchar sobre `contain` nunca deforma.
            transform: ensanche === 1 ? undefined : `scaleX(${ensanche})`,
          }}
        />

        {/* «Conectando»: el logo del canal, grande, respirando —como Apple TV—
            en vez de un anillo y «Sintonizando X…». Dice QUÉ se está
            cargando antes de leer nada, y a un niño o a una persona mayor le
            confirma que el mando hizo caso.

            Se rinde ante los otros dos avisos: si hay que tocar o la señal
            falló, «Conectando» ya no es verdad y taparía el botón que hay que
            pulsar. No recibe toques (`pointer-events: none` en la hoja): el
            dedo sigue cayendo en el `<video>`. */}
        {sintonizando && !streamError && !needsUserGesture && (
          <div className="player-conectando" role="status">
            <LogoCanal key={channel.id} channel={channel} className="player-conectando-logo" />
            <p className="player-conectando-texto">
              {tarda ? "Está tardando un poco…" : `Conectando con ${channel.name}…`}
            </p>
          </div>
        )}

        {/* Tirón a mitad de emisión: ya hubo imagen, así que no es conectar
            de nuevo, solo un anillo pequeño sobre un velo leve.

            Solo con el vídeo en marcha: en pausa el anillo girando sobre una
            imagen quieta decía «cargando» cuando lo que pasaba era «en
            pausa». Lo vio el dueño en su iPhone. */}
        {!sintonizando && isPlaying && emision.buffering && !streamError && !needsUserGesture && (
          <div className="player-cargando" role="status" aria-label="Cargando">
            <span className="player-anillo" aria-hidden="true" />
          </div>
        )}

        {/* «Toca para ver»: el navegador no dejó arrancar solo (Safari con
            ahorro de batería). Un único botón del tamaño del vídeo, para que
            arranque se toque donde se toque; el fotograma se sigue viendo
            debajo y confirma que el canal está ahí.

            Sin explicaciones técnicas: «este navegador no deja…» era falso
            con el ahorro de batería y no le dice nada a quien solo quiere ver
            la tele. Lo que dice depende de con qué se maneja. */}
        {needsUserGesture && !streamError && (
          <button
            type="button"
            data-nav="button"
            ref={enfocarConMando}
            className="player-toca"
            onClick={handleEnableSound}
            aria-label={`Ver ${channel.name}`}
          >
            <span className="player-toca-circulo" aria-hidden="true">
              <Play fill="currentColor" strokeWidth={0} />
            </span>
            <span className="player-toca-texto" aria-hidden="true">
              <span className="player-con-tacto">Toca para ver</span>
              <span className="player-con-mando">Pulsa OK para ver</span>
            </span>
          </button>
        )}

        {/* «Sin señal»: el logo apagado dice qué canal falló sin leer nada, y
            dos salidas claras. «Otro canal» importa tanto como Reintentar:
            un canal caído suele seguir caído un rato. */}
        {streamError && (
          <div role="alert" className="player-fallo">
            <LogoCanal key={channel.id} channel={channel} className="player-conectando-logo" />
            <p className="player-fallo-titulo">Sin señal</p>
            <p className="player-fallo-detalle">
              {channel.name} no está emitiendo ahora. Suele volver en un rato.
            </p>
            <div className="player-fallo-acciones">
              <button
                type="button"
                data-nav="button"
                ref={enfocarConMando}
                onClick={handleRetry}
                className="player-btn is-primary"
              >
                <RefreshCw aria-hidden="true" />
                Reintentar
              </button>
              {onSiguiente && (
                <button
                  type="button"
                  data-nav="button"
                  onClick={onSiguiente}
                  className="player-btn"
                >
                  <SkipForward aria-hidden="true" fill="currentColor" />
                  Otro canal
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }),
);

export default StreamPlayer;
