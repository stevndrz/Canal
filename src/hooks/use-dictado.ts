"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { IDIOMA, hayDictado, limpiarDictado, mensajeDeError, motorDeDictado } from "@/lib/dictado";

/** Cableado de `SpeechRecognition` (dos nombres, sin tipos); las decisiones, en `lib/dictado.ts`. */

/** Lo mínimo del API, que TypeScript no trae. */
interface ReconocimientoLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  abort: () => void;
  onresult: ((evento: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((evento: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

export function useDictado(alDictar: (texto: string) => void) {
  const [soportado, setSoportado] = useState(false);
  const [escuchando, setEscuchando] = useState(false);
  const [error, setError] = useState("");

  const reconocimientoRef = useRef<ReconocimientoLike | null>(null);
  // En una ref: como dependencia, cada pulsación del buscador reconstruiría el
  // reconocedor a mitad de una frase.
  const alDictarRef = useRef(alDictar);
  useEffect(() => {
    alDictarRef.current = alDictar;
  }, [alDictar]);

  useEffect(() => {
    // Tras montar: en el servidor no hay `navigator` y decidirlo antes rompería la hidratación.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSoportado(
      hayDictado({
        SpeechRecognition: (window as unknown as Record<string, unknown>).SpeechRecognition,
        webkitSpeechRecognition: (window as unknown as Record<string, unknown>)
          .webkitSpeechRecognition,
        mediaDevices: navigator.mediaDevices,
      }),
    );
  }, []);

  // Cortar al desmontar: sin esto el micrófono se queda abierto al salir de la
  // pantalla, con su indicador encendido y sin nadie escuchando el resultado.
  useEffect(() => {
    return () => {
      reconocimientoRef.current?.abort();
      reconocimientoRef.current = null;
    };
  }, []);

  const escuchar = useCallback(() => {
    if (reconocimientoRef.current) {
      // Segunda pulsación: se corta. El botón hace las dos cosas porque en un
      // mando no sobra ningún destino de foco.
      reconocimientoRef.current.abort();
      reconocimientoRef.current = null;
      setEscuchando(false);
      return;
    }

    const Motor = motorDeDictado({
      SpeechRecognition: (window as unknown as Record<string, unknown>).SpeechRecognition,
      webkitSpeechRecognition: (window as unknown as Record<string, unknown>)
        .webkitSpeechRecognition,
      mediaDevices: navigator.mediaDevices,
    }) as (new () => ReconocimientoLike) | null;
    if (!Motor) return;

    setError("");

    let reconocimiento: ReconocimientoLike;
    try {
      reconocimiento = new Motor();
    } catch {
      // Algunas teles exponen el constructor y revientan al usarlo: se apaga el botón.
      setSoportado(false);
      return;
    }

    reconocimiento.lang = IDIOMA;
    // Una frase y para: `continuous` dejaría el micrófono abierto sin motivo.
    reconocimiento.continuous = false;
    reconocimiento.interimResults = false;
    reconocimiento.maxAlternatives = 1;

    reconocimiento.onresult = (evento) => {
      const texto = evento.results?.[0]?.[0]?.transcript ?? "";
      const limpio = limpiarDictado(texto);
      if (limpio) alDictarRef.current(limpio);
    };

    reconocimiento.onerror = (evento) => {
      const mensaje = mensajeDeError(evento?.error ?? "");
      // Cadena vacía = cancelación: no merece aviso.
      if (mensaje) setError(mensaje);
    };

    reconocimiento.onend = () => {
      reconocimientoRef.current = null;
      setEscuchando(false);
    };

    reconocimientoRef.current = reconocimiento;
    setEscuchando(true);

    try {
      reconocimiento.start();
    } catch {
      reconocimientoRef.current = null;
      setEscuchando(false);
    }
  }, []);

  return { soportado, escuchando, error, escuchar };
}
