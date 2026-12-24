"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  type MemoriaProgreso,
  type Marca,
  marcar,
  olvidar,
  podar,
  posicionGuardada,
} from "@/lib/progreso";

const CLAVE = "canalcasa:progreso";

/** `timeupdate` salta cuatro veces por segundo; cinco segundos es lo más que se pierde. */
const CADA_MS = 5_000;

/** Lo guardado, o vacío. Nunca revienta: el almacenamiento puede estar cerrado. */
export function leerProgreso(): MemoriaProgreso {
  try {
    const crudo = window.localStorage.getItem(CLAVE);
    if (!crudo) return {};
    const guardado = JSON.parse(crudo) as unknown;
    if (!guardado || typeof guardado !== "object" || Array.isArray(guardado)) return {};
    return guardado as MemoriaProgreso;
  } catch {
    // Modo privado en webOS, cuota llena, JSON de otra versión: se empieza
    // vacío. Perder el progreso es molesto; no poder abrir la app, peor.
    return {};
  }
}

function escribirProgreso(memoria: MemoriaProgreso): void {
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(memoria));
  } catch {
    /* ver `leerProgreso` */
  }
}

/**
 * Sin estado de React: sería un render cada cinco segundos encima del `<video>`. Sin clave, no hace nada.
 * `retoma` a `false` guarda por dónde va pero no salta ahí al cargar.
 */
export function useSeguirViendo(clave: string | undefined, retoma = true) {
  const ultimaEscrituraRef = useRef(0);
  /** Por referencia: en una sala la clave cambia con quien dirige, y como dependencia recargaba el vídeo desde cero. */
  const actualRef = useRef({ clave, retoma });
  useEffect(() => {
    actualRef.current = { clave, retoma };
  });

  /** Función y no valor: se lee en `loadedmetadata`, cuando el `<video>` ya acepta `currentTime`. */
  const posicionParaRetomar = useCallback((): number | undefined => {
    const { clave, retoma } = actualRef.current;
    return clave && retoma ? posicionGuardada(leerProgreso(), clave) : undefined;
  }, []);

  /** `forzar` al pausar, terminar y salir: esperar al reloj perdería justo esa posición. */
  const apuntar = useCallback((posicion: number, duracion: number, forzar = false) => {
    const { clave } = actualRef.current;
    // Un vídeo sin empezar no dice nada: apuntar su segundo 0 borraría el «iba por 47:10» de ayer.
    if (!clave || !(posicion >= 1) || !Number.isFinite(duracion)) return;

    const ahora = Date.now();
    if (!forzar && ahora - ultimaEscrituraRef.current < CADA_MS) return;
    ultimaEscrituraRef.current = ahora;

    const marca: Marca = { posicion, duracion, visto: ahora };
    const siguiente = marcar(leerProgreso(), clave, marca);
    escribirProgreso(siguiente);
  }, []);

  return { posicionParaRetomar, apuntar };
}

/** Para quien lo enseña: con estado, leído al montar; al volver se remonta. */
export function useProgreso() {
  const [memoria, setMemoria] = useState<MemoriaProgreso>({});

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMemoria(podar(leerProgreso(), Date.now()));
  }, []);

  /** Quitar algo de la fila. Lo que se quita no vuelve. */
  const olvidarTitulo = useCallback((clave: string) => {
    setMemoria((actual) => {
      const siguiente = olvidar(actual, clave);
      if (siguiente === actual) return actual;
      escribirProgreso(siguiente);
      return siguiente;
    });
  }, []);

  return { memoria, olvidarTitulo };
}
