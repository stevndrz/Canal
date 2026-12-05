"use client";

import { useEffect, type RefObject } from "react";
import { PANTALLA_ENCENDIDA_MS, destinoDeSalto, metadatosDe, posicionDe } from "@/lib/reproduccion/sesion-medios";

const SALTO_S = 10;

/**
 * La película en la pantalla de bloqueo y los auriculares. Mueve el `<video>`; la sala
 * hace lo demás, así que pausar desde ahí pausa a todos.
 */
export function useSesionDeMedios(videoRef: RefObject<HTMLVideoElement | null>, titulo: string, caratula?: string | null, activo = true) {
  useEffect(() => {
    const video = videoRef.current;
    if (!activo || !video || typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const sesion = navigator.mediaSession;

    const poner = (accion: MediaSessionAction, fn: MediaSessionActionHandler | null) => {
      try {
        sesion.setActionHandler(accion, fn);
      } catch {
        // Este navegador no conoce esa acción: las demás siguen valiendo.
      }
    };
    const contarPosicion = () => {
      const posicion = posicionDe(video.duration, video.currentTime, video.playbackRate);
      if (!posicion) return;
      try {
        sesion.setPositionState(posicion);
      } catch {
        // Sin barra de avance en la pantalla de bloqueo; lo demás funciona.
      }
    };
    const contarEstado = () => {
      sesion.playbackState = video.paused ? "paused" : "playing";
      contarPosicion();
    };

    if (typeof MediaMetadata !== "undefined") sesion.metadata = new MediaMetadata(metadatosDe(titulo, caratula));
    /* Play y pausa no se registran: un play del sistema que nadie pulsó arrancaría a toda la sala. */
    poner("seekbackward", (d) => {
      video.currentTime = destinoDeSalto(video.currentTime, video.duration, -(d.seekOffset || SALTO_S));
    });
    poner("seekforward", (d) => {
      video.currentTime = destinoDeSalto(video.currentTime, video.duration, d.seekOffset || SALTO_S);
    });
    poner("seekto", (d) => {
      if (typeof d.seekTime === "number") video.currentTime = destinoDeSalto(d.seekTime, video.duration, 0);
    });

    const eventos = ["play", "pause", "seeked", "ratechange", "durationchange"] as const;
    for (const e of eventos) video.addEventListener(e, contarEstado);
    contarEstado();

    return () => {
      for (const e of eventos) video.removeEventListener(e, contarEstado);
      for (const accion of ["seekbackward", "seekforward", "seekto"] as const) poner(accion, null);
      sesion.metadata = null;
      sesion.playbackState = "none";
    };
  }, [videoRef, titulo, caratula, activo]);
}

/**
 * Pantalla encendida (Wake Lock) en pausa o esperando; con la película en marcha ya la
 * mantiene el navegador. Cada `renovar` reinicia el plazo.
 */
export function useMantenerPantalla(activo: boolean, renovar: unknown = null) {
  useEffect(() => {
    if (!activo || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let cerrojo: WakeLockSentinel | null = null;
    let vivo = true;

    const pedir = async () => {
      if (!vivo || cerrojo || document.visibilityState !== "visible") return;
      try {
        const nuevo = await navigator.wakeLock.request("screen");
        if (!vivo) {
          void nuevo.release().catch(() => {});
          return;
        }
        cerrojo = nuevo;
        nuevo.addEventListener("release", () => {
          if (cerrojo === nuevo) cerrojo = null;
        });
      } catch {
        // Batería baja o permiso negado: la pantalla se apagará como siempre.
      }
    };
    const soltar = () => {
      const actual = cerrojo;
      cerrojo = null;
      void actual?.release().catch(() => {});
    };
    const alVolver = () => {
      if (document.visibilityState === "visible") void pedir();
    };

    void pedir();
    document.addEventListener("visibilitychange", alVolver);
    const caduca = window.setTimeout(() => {
      vivo = false;
      soltar();
    }, PANTALLA_ENCENDIDA_MS);
    return () => {
      vivo = false;
      window.clearTimeout(caduca);
      document.removeEventListener("visibilitychange", alVolver);
      soltar();
    };
  }, [activo, renovar]);
}
