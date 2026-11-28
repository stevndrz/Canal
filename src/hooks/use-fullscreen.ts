"use client";

import { useCallback, useEffect, useState } from "react";
import { girarAHorizontal, soltarOrientacion } from "@/lib/orientacion";

/**
 * Pantalla completa también en iPhone, donde solo existe `video.webkitEnterFullscreen()`.
 * Orden: estándar, WebKit en el contenedor, WebKit en el `<video>`.
 */

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface FullscreenVideo extends HTMLVideoElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
  /** Solo iPhone: abre el reproductor nativo a pantalla completa. */
  webkitEnterFullscreen?: () => void;
  webkitDisplayingFullscreen?: boolean;
}

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

export function useFullscreen(
  containerRef: React.RefObject<HTMLElement | null>,
  videoRef: React.RefObject<HTMLVideoElement | null>
) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSupported, setIsSupported] = useState(false);

  useEffect(() => {
    const container = containerRef.current as FullscreenElement | null;
    const video = videoRef.current as FullscreenVideo | null;
    setIsSupported(
      Boolean(
        container?.requestFullscreen ||
          container?.webkitRequestFullscreen ||
          video?.webkitEnterFullscreen
      )
    );
  }, [containerRef, videoRef]);

  useEffect(() => {
    const doc = document as FullscreenDocument;
    const video = videoRef.current as FullscreenVideo | null;

    const syncFromDocument = () => {
      const dentro = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
      setIsFullscreen(dentro);
      // El gesto Atrás de Android solo dispara este evento: si no se suelta aquí, queda girado.
      if (!dentro) soltarOrientacion();
    };
    // En iPhone la salida no dispara fullscreenchange: hay eventos propios.
    const handleEnterNative = () => setIsFullscreen(true);
    const handleExitNative = () => setIsFullscreen(false);

    document.addEventListener("fullscreenchange", syncFromDocument);
    document.addEventListener("webkitfullscreenchange", syncFromDocument);
    video?.addEventListener("webkitbeginfullscreen", handleEnterNative);
    video?.addEventListener("webkitendfullscreen", handleExitNative);

    return () => {
      document.removeEventListener("fullscreenchange", syncFromDocument);
      document.removeEventListener("webkitfullscreenchange", syncFromDocument);
      video?.removeEventListener("webkitbeginfullscreen", handleEnterNative);
      video?.removeEventListener("webkitendfullscreen", handleExitNative);
    };
  }, [videoRef]);

  const toggleFullscreen = useCallback(async () => {
    const doc = document as FullscreenDocument;
    const container = containerRef.current as FullscreenElement | null;
    const video = videoRef.current as FullscreenVideo | null;

    // Salir
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      soltarOrientacion();
      try {
        await (doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.());
      } catch {
        // Algunos navegadores rechazan si ya se salió por gesto del usuario.
      }
      return;
    }
    if (video?.webkitDisplayingFullscreen) {
      (video as unknown as { webkitExitFullscreen?: () => void }).webkitExitFullscreen?.();
      return;
    }

    // Entrar sobre el contenedor, para conservar nuestros controles. Si lo rechaza (algunas
    // teles), sobre `document.documentElement`, que es lo que oculta el marco del navegador.
    try {
      // Tras cada `await` concedido, girar el Android a horizontal: Chrome
      // solo deja bloquear la orientación con la pantalla completa ya dada.
      if (container?.requestFullscreen) {
        await container.requestFullscreen();
        await girarAHorizontal();
        return;
      }
      if (container?.webkitRequestFullscreen) {
        await container.webkitRequestFullscreen();
        await girarAHorizontal();
        return;
      }
    } catch {
      // Sigue al respaldo de abajo en vez de darse por vencido aquí.
    }

    try {
      const root = document.documentElement as FullscreenElement;
      if (root.requestFullscreen) {
        await root.requestFullscreen();
        await girarAHorizontal();
        return;
      }
      if (root.webkitRequestFullscreen) {
        await root.webkitRequestFullscreen();
        await girarAHorizontal();
        return;
      }
    } catch {
      // Cae al modo nativo del <video>, último recurso y solo real en iPhone.
    }

    // iPhone: única vía posible; abre el reproductor del sistema.
    if (video?.webkitEnterFullscreen) {
      try {
        video.webkitEnterFullscreen();
      } catch {
        // Solo funciona tras cargar metadatos; el usuario puede reintentar.
      }
    }
  }, [containerRef, videoRef]);

  return { isFullscreen, isSupported, toggleFullscreen };
}
