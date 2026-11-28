"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { extraImagenEnImagen, extrasCast, PlayerControls } from "@/components/player/player-controls";
import { estadoDeEmision, InfoVivo } from "@/components/player/info-vivo";
import { useCast } from "@/hooks/use-cast";
import { useImagenEnImagen } from "@/hooks/use-imagen-en-imagen";
import { esIPhone } from "@/lib/dispositivo";
import { girarAHorizontal } from "@/lib/orientacion";
import { esToqueEnElVideo } from "@/lib/toque-en-el-video";
import { cambioDeSalud } from "@/lib/salud-de-la-emision";
import type { Channel, PlaybackSettings } from "@/lib/types";
import StreamPlayer, {
  type StreamPlayerHandle,
  type StreamPlayerState,
} from "@/components/stream-player";

/**
 * El directo de Inicio. Comparte `StreamPlayer` con el grande; nunca están montados
 * a la vez (doble ancho de banda y dos audios).
 */
interface LiveCardProps {
  channel: Channel;
  settings: PlaybackSettings;
  /** Pasar a pantalla completa con este canal. */
  onExpand: (channel: Channel) => void;
  /** Cambiar de canal sin salir de Inicio. */
  onNext: () => void;
  onPrev: () => void;
  /** Solo los toques al botón de sonido: los silencios del arranque escribirían ruido. */
  onSilencio?: (mudo: boolean) => void;
  /** Si el canal dio imagen o falló: lo único que se sabe de verdad. Ver `canales-caidos.ts`. */
  onSalud?: (canalId: number, funciona: boolean) => void;
  /** Con imagen en imagen puesta, el shell no desmonta la tarjeta al cambiar de vista. */
  onImagenEnImagen?: (activa: boolean) => void;
}

export function LiveCard({
  channel,
  settings,
  onExpand,
  onNext,
  onPrev,
  onSilencio,
  onSalud,
  onImagenEnImagen,
}: LiveCardProps) {
  const playerRef = useRef<StreamPlayerHandle | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [state, setState] = useState<StreamPlayerState>({
    isPlaying: true,
    isMuted: true,
    streamError: false,
    needsUserGesture: false,
  });

  /**
   * Estable a la fuerza: en línea abría un bucle de render que bloqueaba las transiciones.
   * Salud por flanco: por nivel, un canal caído escribía y reordenaba en cada vuelta.
   */
  const previo = useRef<{ canal: number; lectura: StreamPlayerState } | null>(null);
  const alCambiarEstado = useCallback(
    (siguiente: StreamPlayerState) => {
      setState(siguiente);
      // La `ref` guarda de qué canal es la lectura: compararla con otro canal inventaría un flanco.
      const anterior = previo.current?.canal === channel.id ? previo.current.lectura : undefined;
      // «Funciona» es haber dado imagen: `isPlaying` sale `true` al zapear y un caído «revivía».
      const lectura = { ...siguiente, isPlaying: siguiente.isPlaying && siguiente.ttffMs !== undefined };
      previo.current = { canal: channel.id, lectura };
      const cambio = cambioDeSalud(anterior, lectura);
      if (cambio) onSalud?.(channel.id, cambio === "revivio");
    },
    [channel.id, onSalud],
  );

  /**
   * `requestFullscreen` solo va dentro de un gesto, así que se pide aquí. En iPhone no se
   * cambia de vista: desmontaría el `<video>` y iOS cancelaría la pantalla completa.
   */
  const expandir = useCallback(() => {
    if (esIPhone()) {
      pedirPantallaCompletaIPhone(playerRef.current?.video() ?? null);
      return;
    }
    // Sin `await`: `requestFullscreen` tiene que salir dentro del gesto de la
    // persona, y esperar aquí devolvería el control al navegador antes.
    void pedirPantallaCompleta();
    onExpand(channel);
  }, [onExpand, channel]);

  /** Sin temporizador para el doble clic: el retardo en pausar se nota más que el parpadeo. */
  const alTocar = useCallback(
    (evento: React.MouseEvent) => {
      // Mientras conecta no hay nada que pausar: tocar para «ver si va» paraba
      // el arranque, y el `play()` interrumpido acababa en un aviso falso.
      if (!esToqueEnElVideo(evento.target) || state.conectando) return;
      playerRef.current?.togglePlay();
    },
    [state.conectando],
  );

  // El vídeo real vive dentro de StreamPlayer y se expone por método; Cast lo
  // necesita como ref, así que se copia en cuanto existe.
  useEffect(() => {
    videoRef.current = playerRef.current?.video() ?? null;
  }, [channel.streamUrl]);

  const { castMethod, isCasting, startCasting, stopCasting, castError, dismissCastError } = useCast(
    videoRef,
    channel.streamUrl,
    channel.name,
  );

  const pip = useImagenEnImagen(videoRef, channel.streamUrl);
  useEffect(() => {
    onImagenEnImagen?.(pip.activa);
  }, [pip.activa, onImagenEnImagen]);
  // Desmontada a media ventanita (al ir a pantalla completa), el navegador la
  // cierra sin avisar a este oyente, que ya no está: se avisa aquí.
  useEffect(() => () => onImagenEnImagen?.(false), [onImagenEnImagen]);

  const transmision = [
    ...extraImagenEnImagen(pip),
    ...extrasCast({ metodo: castMethod, isCasting, startCasting, stopCasting }),
  ];

  return (
    <section
      className="live-card"
      aria-label={`En directo: ${channel.name}`}
    >
      {/* Sin `role="button"` ni `aria-label` en el vídeo: repetían palabra por
          palabra los del botón «Pantalla completa», y un lector de pantalla
          anunciaba dos veces el mismo mando. El doble clic se queda porque es
          lo que espera quien viene de un reproductor de escritorio.

          Un solo marco. Antes eran dos cajas con borde, una dentro de otra
          (`.live-card-marco` gris y `.live-card-video` negra), y se leía como
          un formulario y no como una pantalla. */}
      <div className="live-card-marco">
        <div className="live-card-video" onClick={alTocar} onDoubleClick={expandir}>
          <StreamPlayer
            ref={playerRef}
            channel={channel}
            settings={settings}
            onStateChange={alCambiarEstado}
            onSiguiente={onNext}
          />
          {/* El fallo lo cuenta `StreamPlayer`, que es quien sabe qué pasó; aquí
              no se repite. */}
        </div>

        {/* El pie: quién está en el aire y los mandos, en la misma franja.
            En escritorio va ENCIMA del borde inferior del vídeo, sobre un
            degradado, como el rótulo de una tele de pago. En teléfono va
            debajo: ahí la imagen es pequeña y taparla cuesta caro.

            Por encima del velo de «Sintonizando» (`z-index`), que antes se
            comía la cabecera: por eso «Canal 7» y «EN VIVO» se veían grises. */}
        <div className="live-card-pie">
          <InfoVivo channel={channel} estado={estadoDeEmision(state)} talla="compacta" />
          <PlayerControls
            variant="embedded"
            isPlaying={state.isPlaying}
            isMuted={state.isMuted}
            onTogglePlay={() => playerRef.current?.togglePlay()}
            onToggleMute={() => {
              playerRef.current?.toggleMute();
              onSilencio?.(!state.isMuted);
            }}
            onPrev={onPrev}
            onNext={onNext}
            fullscreen={{ active: false, onToggle: expandir }}
            big={settings.bigControls}
            extras={transmision}
          />
        </div>
      </div>

      {castError && (
        <p className="live-card-error" role="status">
          {castError}
          <button type="button" data-nav="button" onClick={dismissCastError} aria-label="Cerrar aviso">
            ✕
          </button>
        </p>
      )}
    </section>
  );
}

/**
 * Sobre el documento, que sobrevive al cambio de vista. Se espera cada intento
 * para probar el siguiente si el navegador lo rechaza.
 */
async function pedirPantallaCompleta(): Promise<void> {
  const raiz = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };
  try {
    if (typeof raiz.requestFullscreen === "function") {
      await raiz.requestFullscreen({ navigationUI: "hide" });
    } else if (typeof raiz.webkitRequestFullscreen === "function") {
      await raiz.webkitRequestFullscreen();
    }
    // Con la pantalla ya concedida Chrome deja girar; las guardas viven en `orientacion.ts`.
    await girarAHorizontal();
  } catch {
    // Algunos navegadores de televisor la rechazan sobre <html>. No hay más
    // respaldo que ofrecer: la vista igualmente ocupa toda la ventana.
  }
}

/**
 * En iPhone, el reproductor del sistema: Safari solo da la pantalla a un `<video>`.
 * Espera a los metadatos en vez de fallar en silencio; a cambio, AirPlay.
 */
function pedirPantallaCompletaIPhone(video: HTMLVideoElement | null): void {
  const nativo = video as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
  if (!nativo?.webkitEnterFullscreen) return;

  if (nativo.readyState >= 1) {
    nativo.webkitEnterFullscreen();
    return;
  }
  nativo.addEventListener("loadedmetadata", () => nativo.webkitEnterFullscreen?.(), { once: true });
}
