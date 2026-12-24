"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Cast } from "lucide-react";
import { extraImagenEnImagen, extrasCast, ICONO_GUIA } from "@/components/player/player-controls";
import { ControlesVivo } from "@/components/player/controles-vivo";
import { estadoDeEmision } from "@/components/player/info-vivo";
import type { Channel, PlaybackSettings } from "@/lib/types";
import StreamPlayer, {
  type StreamPlayerHandle,
  type StreamPlayerState,
} from "@/components/stream-player";
import { stepChannel } from "@/lib/channels";
import { esToqueEnElVideo } from "@/lib/toque-en-el-video";
import { soltarOrientacion } from "@/lib/orientacion";
import { accionDeTecla } from "@/lib/teclas-mando";
import { GuiaInteractiva, type GuiaInteractivaHandle } from "@/components/player/guia-interactiva";
import { useFullscreen } from "@/hooks/use-fullscreen";
import { esTeclaAtras } from "@/hooks/use-spatial-nav";
import { useCast } from "@/hooks/use-cast";
import { useImagenEnImagen } from "@/hooks/use-imagen-en-imagen";
import { useSaludDelCanal } from "@/hooks/use-salud-del-canal";

interface FullscreenPlayerProps {
  channel: Channel;
  /** Lista visible: define qué zapea ↑↓. La guía recorre `secciones`. */
  playlist: Channel[];
  /** Todo lo que enseña la guía, por secciones (la cadena entera de zapeo). */
  secciones: readonly { titulo: string; canales: readonly Channel[] }[];
  settings: PlaybackSettings;
  onTune: (channel: Channel) => void;
  onExit: () => void;
  /** La persona ha tocado el botón de sonido. Ver `recordarSilencio`. */
  onSilencio?: (mudo: boolean) => void;
  /** Si el canal dio imagen o falló. Ver `canales-caidos.ts`. */
  onSalud?: (canalId: number, funciona: boolean) => void;
}

/* Cinco segundos: que la barra se vaya mientras dudas la hace sentir hostil.
   Solo aquí: los controles de Inicio no se ocultan. */
const CONTROLS_TIMEOUT = 5000;
/* La guía se recorre con calma, leyendo: se cierra sola tras medio minuto
   sin tocar nada, y cada tecla o movimiento dentro reinicia la cuenta. */
const GUIDE_TIMEOUT = 30000;

export function FullscreenPlayer({
  channel,
  playlist,
  secciones,
  settings,
  onTune,
  onExit,
  onSilencio,
  onSalud,
}: FullscreenPlayerProps) {
  const playerRef = useRef<StreamPlayerHandle | null>(null);
  const controlsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const guideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const guiaRef = useRef<GuiaInteractivaHandle | null>(null);

  // `useLayoutEffect` y no `useEffect`: `useCast` lee `videoElRef.current` en su propio
  // efecto del mismo commit y, si no, veía siempre `null`.
  useLayoutEffect(() => {
    videoElRef.current = playerRef.current?.video() ?? null;
  }, [channel.id]);

  /** Pantalla completa de verdad (Fullscreen API), no solo CSS: si no, el marco del navegador seguía encima. */
  const { toggleFullscreen } = useFullscreen(containerRef, videoElRef);

  // Transmitir desde el teléfono, con el mismo <video> real que la pantalla completa.
  const { castMethod, isCasting, startCasting, stopCasting, castError, dismissCastError } =
    useCast(videoElRef, channel.streamUrl, channel.name);

  // Imagen en imagen: el canal en una ventanita para seguir usando el móvil o
  // el PC. Al salir de esta pantalla se cierra (el vídeo es de esta pantalla).
  const pip = useImagenEnImagen(videoElRef, channel.id);


  const [showControls, setShowControls] = useState(true);
  const [showGuide, setShowGuide] = useState(false);
  const [state, setState] = useState<StreamPlayerState>({
    isPlaying: true,
    isMuted: false,
    streamError: false,
    needsUserGesture: false,
  });
  const anotarSalud = useSaludDelCanal(channel.id, onSalud);
  const alCambiarEstado = useCallback(
    (siguiente: StreamPlayerState) => {
      setState(siguiente);
      anotarSalud(siguiente);
    },
    [anotarSalud],
  );

  const estado = estadoDeEmision(state);
  /** Con un aviso que pide acción, el dial se aparta: caía encima del título del aviso. */
  const conAviso = state.streamError || state.needsUserGesture;

  const wake = useCallback(() => {
    setShowControls(true);
    if (controlsTimer.current) clearTimeout(controlsTimer.current);
    controlsTimer.current = setTimeout(() => setShowControls(false), CONTROLS_TIMEOUT);
  }, []);

  const openGuide = useCallback(() => {
    setShowGuide(true);
    if (guideTimer.current) clearTimeout(guideTimer.current);
    guideTimer.current = setTimeout(() => setShowGuide(false), GUIDE_TIMEOUT);
  }, []);

  const cerrarGuia = useCallback(() => {
    setShowGuide(false);
    if (guideTimer.current) clearTimeout(guideTimer.current);
  }, []);

  /**
   * Zapear enseña el rótulo, no la guía: abrirla en cada ↑/↓ hacía saltar la pantalla.
   * La guía solo si se pide; si ya estaba abierta, sigue al canal.
   */
  const zap = useCallback(
    (delta: number) => {
      const next = stepChannel(playlist, channel.id, delta);
      if (!next) return;
      onTune(next);
      if (showGuide) openGuide();
      wake();
    },
    [playlist, channel.id, onTune, openGuide, wake, showGuide],
  );

  useEffect(() => {
    // Reinicia la visibilidad de controles y su temporizador cada vez que
    // cambia el canal sintonizado.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    wake();
    return () => {
      if (controlsTimer.current) clearTimeout(controlsTimer.current);
      if (guideTimer.current) clearTimeout(guideTimer.current);
    };
  }, [channel.id, wake]);

  /** Tocar pausa y reanuda; mientras conecta solo despierta, o el `pause()` cortaba el arranque. */
  const alTocar = useCallback(
    (evento: React.MouseEvent) => {
      if (!esToqueEnElVideo(evento.target)) return;
      if (!state.conectando) playerRef.current?.togglePlay();
      wake();
    },
    [wake, state.conectando],
  );

  /**
   * Recorre aviso y barra con el mando (`use-spatial-nav` está apagado: las flechas zapean).
   * Salta lo oculto con `visibility`; la primera pulsación entra por el aviso o Pausar.
   */
  const moverFoco = useCallback(
    (delta: number) => {
      wake();
      const raiz = containerRef.current;
      if (!raiz) return;
      const botones = [
        ...raiz.querySelectorAll<HTMLElement>(
          ".player-toca, .player-fallo [data-nav], .player-bar [data-nav]",
        ),
      ].filter((boton) => getComputedStyle(boton).visibility !== "hidden");
      if (botones.length === 0) return;
      const actual = botones.indexOf(document.activeElement as HTMLElement);
      if (actual === -1) {
        const primero =
          botones.find((boton) => !boton.closest(".player-bar")) ??
          botones.find((boton) => boton.classList.contains("is-primary")) ??
          botones[0];
        primero.focus();
        return;
      }
      botones[(actual + delta + botones.length) % botones.length].focus();
    },
    [wake],
  );

  /** Al salir un aviso, el foco deja el dial: en Chromium < 100 un botón oculto conserva el foco. */
  useEffect(() => {
    if (!conAviso) return;
    const activo = document.activeElement as HTMLElement | null;
    if (!activo?.closest(".vivo-dial")) return;
    containerRef.current
      ?.querySelector<HTMLElement>(".player-toca, .player-fallo [data-nav]")
      ?.focus();
  }, [conAviso]);

  /** Deshace todo (Fullscreen API y vista inmersiva), igual con el botón que con Atrás. */
  const salir = useCallback(() => {
    // Antes que nada: si el teléfono se giró al entrar, vuelve a mandar quien
    // lo sostiene. Ver `orientacion.ts`.
    soltarOrientacion();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    onExit();
  }, [onExit]);

  /**
   * ↑↓ canal, ←→ barra, OK botón o guía, ⏯ reproducir/pausar, Atrás salir.
   * Las teclas de reproducción hacen falta: en un mando no hay espacio ni «k».
   */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Atrás primero, por nombre y por código (Tizen manda 10009). Con la guía abierta
      // la cierra a ella: no queda otra tecla libre para volver a los controles.
      if (esTeclaAtras(event)) {
        event.preventDefault();
        // `stopPropagation` obligatorio: `useSpatialNav` también oye Atrás en la ventana y
        // sacaba de pantalla completa en la misma pulsación que cerraba la guía.
        event.stopPropagation();
        if (showGuide) {
          setShowGuide(false);
          return;
        }
        salir();
        return;
      }

      // Con la guía abierta, las flechas y OK son suyas: recorrerla no cambia
      // de canal, solo OK sintoniza. Ver `guia-interactiva.tsx`.
      if (showGuide && guiaRef.current?.tecla(event)) return;

      // Donde OK es del control (barra y avisos); fuera de ellos, OK abre o cierra la guía.
      const enUnControl = (document.activeElement as HTMLElement | null)?.closest(
        ".player-bar, .player-fallo, .player-toca",
      );

      switch (event.key) {
        case "ArrowUp":
          event.preventDefault();
          zap(-1);
          return;
        case "ArrowDown":
          event.preventDefault();
          zap(1);
          return;
        /** Con la guía, ←→ recorren canales; sin ella, la barra, que no se alcanzaba de otra forma. */
        case "ArrowLeft":
          event.preventDefault();
          moverFoco(-1);
          return;
        case "ArrowRight":
          event.preventDefault();
          moverFoco(1);
          return;
        case "Enter":
          // Con un botón enfocado, el navegador ya lo pulsa solo: interceptar
          // aquí sería robarle el OK al control que la persona acaba de elegir.
          if (enUnControl) return;
          event.preventDefault();
          if (showGuide) setShowGuide(false);
          else openGuide();
          return;
        case " ":
        case "k":
          event.preventDefault();
          playerRef.current?.togglePlay();
          wake();
          return;
        case "m":
        case "M":
          playerRef.current?.toggleMute();
          wake();
          return;
        default:
          break;
      }

      /** Después del `switch`: en Tizen 4 y 5 estas teclas llegan como "Unidentified". Ver `teclas-mando.ts`. */
      switch (accionDeTecla(event)) {
        // Parar = pausar: en directo, detener del todo dejaría un negro sin vuelta con el mando.
        case "reproducir":
        case "parar":
          event.preventDefault();
          playerRef.current?.togglePlay();
          wake();
          return;
        // Los botones de canal del mando hacen lo mismo que ↑ y ↓: es lo que
        // dice el dibujo de la tecla, y no tiene sentido que zapeen distinto.
        case "canal-arriba":
          event.preventDefault();
          zap(-1);
          return;
        case "canal-abajo":
          event.preventDefault();
          zap(1);
          return;
        // Info enseña el rótulo; si ya se veía, abre la guía.
        case "info":
          event.preventDefault();
          if (showControls) openGuide();
          else wake();
          return;
        default:
          wake();
      }
    };

    // En CAPTURA, para oír Atrás antes que `useSpatialNav`, que se montó antes.
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [zap, showGuide, showControls, openGuide, wake, moverFoco, salir]);

  /** Al esconderse la barra se suelta el foco: OK no puede pulsar algo que no se ve. */
  useEffect(() => {
    if (showControls) return;
    const activo = document.activeElement as HTMLElement | null;
    if (activo?.closest(".player-bar")) activo.blur();
  }, [showControls]);


  return (
    <div
      ref={containerRef}
      /* `con-controles`: el logo espera a que se escondan. `con-aviso` e `is-conectando`
         apartan el dial. */
      className={`reproductor-completo absolute inset-0 z-20 bg-black ${
        showControls ? "con-controles" : ""
      } ${conAviso ? "con-aviso" : ""} ${state.conectando ? "is-conectando" : ""}`}
      onMouseMove={wake}
      /* Tocar pausa/reanuda y el doble toque va a pantalla completa; sin temporizador:
         el segundo clic deshace el primero. Ver `live-card.tsx`. */
      onClick={alTocar}
      onDoubleClick={toggleFullscreen}
    >
      <StreamPlayer
        ref={playerRef}
        channel={channel}
        settings={settings}
        onStateChange={alCambiarEstado}
        onSiguiente={() => zap(1)}
      />

      {/* Velo: oscurece arriba y abajo para que los controles se lean sobre
          cualquier escena. Sin `backdrop-filter`: desenfocar un vídeo en
          directo es lo más caro que se le puede pedir a la GPU de una tele. */}
      <div
        className={`vivo-velo ${showControls ? "is-visible" : ""}`}
        aria-hidden="true"
      />

      <ControlesVivo
        channel={channel}
        estado={estado}
        visible={showControls}
        guiaAbierta={showGuide}
        isPlaying={state.isPlaying}
        isMuted={state.isMuted}
        onTogglePlay={() => {
          playerRef.current?.togglePlay();
          wake();
        }}
        onToggleMute={() => {
          playerRef.current?.toggleMute();
          onSilencio?.(!state.isMuted);
          wake();
        }}
        onPrev={() => zap(-1)}
        onNext={() => zap(1)}
        onSalir={salir}
        extras={[
          {
            id: "guia",
            label: showGuide ? "Cerrar guía" : "Guía de canales",
            icon: ICONO_GUIA,
            expanded: showGuide,
            onClick: () => (showGuide ? setShowGuide(false) : openGuide()),
          },
          ...extraImagenEnImagen(pip),
          ...extrasCast({ metodo: castMethod, isCasting, startCasting, stopCasting }),
        ]}
      />

      {/* Guía: la rejilla de canales y horas, encima del vivo y sin pararlo. */}
      {showGuide && (
        <GuiaInteractiva
          ref={guiaRef}
          secciones={secciones}
          channelId={channel.id}
          onTune={onTune}
          onCerrar={cerrarGuia}
          onActividad={openGuide}
        />
      )}

      {/* Aviso de fallo al transmitir. Antes solo se veía en la consola del
          navegador, así que desde fuera parecía que el botón no hacía nada. */}
      {castError && (
        /* Sin desenfoque: va encima del vídeo en directo (ver `.vivo-aviso`). */
        <div className="vivo-aviso" role="alert">
          <Cast aria-hidden="true" strokeWidth={1.5} className="vivo-aviso-icono" />
          <p>{castError}</p>
          <button
            type="button"
            data-nav="button"
            onClick={dismissCastError}
            aria-label="Cerrar aviso"
            className="vivo-aviso-cerrar"
          >
            ✕
          </button>
        </div>
      )}

    </div>
  );
}
