"use client";

import { useCallback, useSyncExternalStore, type RefObject } from "react";
import {
  alternarImagenEnImagen,
  estaEnImagenEnImagen,
  EVENTOS_PIP,
  pipVetadaPorIOS,
  soportaImagenEnImagen,
  type DocumentoPip,
  type VideoPip,
} from "@/lib/imagen-en-imagen";

/**
 * Imagen en imagen de un `<video>`; `clave` vuelve a poner los oyentes cuando el vídeo cambia.
 * `useSyncExternalStore`: el estado lo sabe el navegador. Reglas en `lib/imagen-en-imagen.ts`.
 */
export function useImagenEnImagen(videoRef: RefObject<HTMLVideoElement | null>, clave?: unknown) {
  const suscribir = useCallback(
    (avisar: () => void) => {
      const video = videoRef.current;
      if (!video) return () => {};
      for (const evento of EVENTOS_PIP) video.addEventListener(evento, avisar);
      return () => {
        for (const evento of EVENTOS_PIP) video.removeEventListener(evento, avisar);
      };
    },
    // `clave` no se lee dentro: está para volver a suscribirse a otro vídeo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [videoRef, clave],
  );

  // Ni en la tele (no hay sobre qué flotar) ni en la app instalada de iPhone (`pipVetadaPorIOS`).
  const soportada = useSyncExternalStore(
    suscribir,
    () =>
      document.documentElement.dataset.pantalla !== "tv" &&
      !pipVetadaPorIOS({
        userAgent: navigator.userAgent,
        maxTouchPoints: navigator.maxTouchPoints,
        standalone: (navigator as Navigator & { standalone?: boolean }).standalone,
        instalada: window.matchMedia?.("(display-mode: standalone)").matches ?? false,
      }) &&
      soportaImagenEnImagen(videoRef.current as VideoPip | null, document as DocumentoPip),
    () => false,
  );
  const activa = useSyncExternalStore(
    suscribir,
    () => estaEnImagenEnImagen(videoRef.current as VideoPip | null, document as DocumentoPip),
    () => false,
  );

  const alternar = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      await alternarImagenEnImagen(video as VideoPip, document as DocumentoPip);
    } catch {
      // Rechazada por el navegador (sin gesto, o el vídeo aún sin cargar): el
      // botón sigue ahí para volver a intentarlo.
    }
  }, [videoRef]);

  return { soportada, activa, alternar };
}
