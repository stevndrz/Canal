"use client";

import type { ReactNode } from "react";
import {
  Airplay,
  Cast,
  List,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { CastMethod } from "@/hooks/use-cast";

/**
 * Barra de controles compartida por Inicio y pantalla completa, directa sobre el degradado
 * del vídeo. Los nombres de clase son ganchos del mando, del detector de toques y del CSS.
 */
export interface PlayerAction {
  id: string;
  label: string;
  icon: ReactNode;
  onClick: () => void;
  /** Refleja el estado en el botón (silencio activo, emitiendo a la TV…). */
  active?: boolean;
  pressed?: boolean;
  expanded?: boolean;
}

interface PlayerControlsProps {
  isPlaying: boolean;
  isMuted: boolean;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onPrev: () => void;
  onNext: () => void;
  /** Entrar o salir de pantalla completa. Un solo botón, un solo estado. */
  fullscreen: { active: boolean; onToggle: () => void };
  /** Guía, cast… Lo que no se usa en cada minuto. */
  extras?: PlayerAction[];
  /** Sube tamaños. */
  big?: boolean;
  /** `embedded` vive debajo del vídeo; `fullscreen`, encima. */
  variant: "embedded" | "fullscreen";
}

export function PlayerControls({
  isPlaying,
  isMuted,
  onTogglePlay,
  onToggleMute,
  onPrev,
  onNext,
  fullscreen,
  extras = [],
  big = false,
  variant,
}: PlayerControlsProps) {
  const clases = ["player-bar", `is-${variant}`, big ? "is-big" : ""].filter(Boolean).join(" ");

  return (
    <div className={clases} role="group" aria-label="Controles de reproducción">
      {/* El dial de transporte: anterior-reproducir-siguiente, en ESE orden.
          El orden es el de cualquier mando físico (⏮ ⏯ ⏭) y la forma también
          separa: redondos los que zapean, blanco el que decide qué pasa con
          la imagen. Es un dial, no una fila. */}
      <div className="player-bar-main">
        <button
          type="button"
          data-nav="button"
          className="player-btn is-extra is-transport"
          aria-label="Canal anterior"
          title="Canal anterior"
          onClick={onPrev}
        >
          <SkipBack aria-hidden="true" fill="currentColor" />
        </button>

        <button
          type="button"
          data-nav="button"
          className="player-btn is-primary"
          aria-label={isPlaying ? "Pausar" : "Reproducir"}
          title={isPlaying ? "Pausar" : "Reproducir"}
          onClick={onTogglePlay}
        >
          {isPlaying ? (
            <Pause aria-hidden="true" fill="currentColor" />
          ) : (
            <Play aria-hidden="true" fill="currentColor" />
          )}
        </button>

        <button
          type="button"
          data-nav="button"
          className="player-btn is-extra is-transport"
          aria-label="Canal siguiente"
          title="Canal siguiente"
          onClick={onNext}
        >
          <SkipForward aria-hidden="true" fill="currentColor" />
        </button>
      </div>

      {/* La tira de sistema: silencio, lo ocasional (guía, cast) y el que
          cambia de modo. Nada de esto zapea ni decide qué se ve — por eso
          vive separado del dial por una línea, no mezclado en la misma fila. */}
      <div className="player-bar-extras">
        <button
          type="button"
          data-nav="button"
          className="player-btn is-extra"
          aria-label={isMuted ? "Activar sonido" : "Silenciar"}
          title={isMuted ? "Activar sonido" : "Silenciar"}
          aria-pressed={isMuted}
          onClick={onToggleMute}
        >
          {isMuted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
        </button>

        {extras.map((accion) => (
          <button
            key={accion.id}
            type="button"
            data-nav="button"
            className={`player-btn is-extra ${accion.active ? "is-emitiendo" : ""}`}
            aria-label={accion.label}
            title={accion.label}
            aria-pressed={accion.pressed}
            aria-expanded={accion.expanded}
            onClick={accion.onClick}
          >
            {accion.icon}
          </button>
        ))}

        <button
          type="button"
          data-nav="button"
          /* `is-mode` conserva su palabra: cambia el modo de toda la app y hay que saber volver. */
          className="player-btn is-extra is-mode"
          aria-label={fullscreen.active ? "Salir de pantalla completa" : "Pantalla completa"}
          title={fullscreen.active ? "Salir de pantalla completa" : "Pantalla completa"}
          onClick={fullscreen.onToggle}
        >
          {fullscreen.active ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
          <span>{fullscreen.active ? "Salir" : "Pantalla"}</span>
        </button>
      </div>
    </div>
  );
}

/** Iconos de los controles ocasionales, para que los dos sitios usen los mismos. */
export const ICONO_GUIA = <List aria-hidden="true" />;
export const ICONO_CAST = <Cast aria-hidden="true" />;
export const ICONO_AIRPLAY = <Airplay aria-hidden="true" />;
export const ICONO_PIP = <PictureInPicture2 aria-hidden="true" />;

/** Imagen en imagen, solo donde funciona de verdad (`lib/imagen-en-imagen.ts`); en la tele, nunca. */
export function extraImagenEnImagen(pip: {
  soportada: boolean;
  activa: boolean;
  alternar: () => Promise<void>;
}): PlayerAction[] {
  if (!pip.soportada) return [];
  return [
    {
      id: "pip",
      label: pip.activa ? "Salir de imagen en imagen" : "Imagen en imagen",
      icon: ICONO_PIP,
      active: pip.activa,
      pressed: pip.activa,
      onClick: () => void pip.alternar(),
    },
  ];
}

/** Un botón por vía de transmisión detectada (Chromecast, AirPlay), igual en los dos reproductores. */
export function extrasCast({
  metodo,
  isCasting,
  startCasting,
  stopCasting,
}: {
  metodo: CastMethod | null;
  isCasting: boolean;
  startCasting: () => void;
  stopCasting: () => void;
}): PlayerAction[] {
  return [
    ...(metodo === "gcast"
      ? [
          {
            id: "chromecast",
            label: isCasting ? "Dejar de transmitir" : "Transmitir con Chromecast",
            icon: ICONO_CAST,
            active: isCasting,
            pressed: isCasting,
            onClick: isCasting ? stopCasting : startCasting,
          },
        ]
      : []),
    ...(metodo === "airplay"
      ? [
          {
            // Como Chromecast: encendido mientras transmite y sirve para cortarlo.
            id: "airplay",
            label: isCasting ? "Dejar de transmitir" : "Transmitir con AirPlay",
            icon: ICONO_AIRPLAY,
            active: isCasting,
            pressed: isCasting,
            onClick: isCasting ? stopCasting : startCasting,
          },
        ]
      : []),
  ];
}
