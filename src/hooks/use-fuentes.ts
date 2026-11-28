"use client";

import { useCallback, useEffect, useState } from "react";
import type { FuentePropia } from "@/lib/fuente-propia/types";
import { claseDeUrl, tituloDesdeUrl, urlUtilizable } from "@/lib/fuente-propia/url";

const CLAVE = "canalcasa:fuentes";

/** Fuentes propias en `localStorage`, leídas tras montar para no romper la hidratación. */
function leerGuardadas(): FuentePropia[] {
  try {
    const crudo = window.localStorage.getItem(CLAVE);
    if (!crudo) return [];
    const guardadas = JSON.parse(crudo) as unknown;
    if (!Array.isArray(guardadas)) return [];
    return guardadas.filter(esFuenteUtilizable);
  } catch {
    // Un JSON corrupto no debe impedir usar la pantalla: se empieza vacío.
    return [];
  }
}

/**
 * Se recomprueba al leer: `localStorage` puede traer cualquier cosa y la `url` va derecha
 * a un `<video>`. Lo que no pase se descarta en silencio.
 */
function esFuenteUtilizable(fuente: unknown): fuente is FuentePropia {
  if (typeof fuente !== "object" || fuente === null) return false;
  const { id, titulo, url } = fuente as Partial<FuentePropia>;
  return (
    typeof id === "string" &&
    typeof titulo === "string" &&
    typeof url === "string" &&
    urlUtilizable(url)
  );
}

export function useFuentes() {
  const [fuentes, setFuentes] = useState<FuentePropia[]>([]);
  const [cargado, setCargado] = useState(false);

  useEffect(() => {
    // `localStorage` solo existe tras montar.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFuentes(leerGuardadas());
    setCargado(true);
  }, []);

  const guardar = useCallback((siguiente: FuentePropia[]) => {
    setFuentes(siguiente);
    try {
      window.localStorage.setItem(CLAVE, JSON.stringify(siguiente));
    } catch {
      // Modo privado o cuota llena: la sesión sigue funcionando en memoria.
    }
  }, []);

  /** Recibe la URL ya resuelta: con un magnet la diferencia la resuelve `resolverFuente`. */
  const anadir = useCallback(
    (url: string, titulo?: string, magnet?: string) => {
      const limpia = url.trim();
      const nueva: FuentePropia = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        // Con un magnet el nombre bueno está en el magnet (`dn=`), no en la
        // URL de la réplica, que suele ser un hash.
        titulo: titulo?.trim() || tituloDesdeUrl(magnet ?? limpia),
        url: limpia,
        clase: magnet ? "magnet" : claseDeUrl(limpia),
        ...(magnet ? { magnet } : {}),
        creadaEn: Date.now(),
      };
      // La última añadida va primero: es la que se acaba de pegar y la que se
      // quiere ver ahora.
      setFuentes((actuales) => {
        const siguiente = [nueva, ...actuales.filter((f) => f.url !== limpia)];
        try {
          window.localStorage.setItem(CLAVE, JSON.stringify(siguiente));
        } catch {
          /* ver `guardar` */
        }
        return siguiente;
      });
      return nueva;
    },
    [],
  );

  const quitar = useCallback(
    (id: string) => guardar(fuentes.filter((fuente) => fuente.id !== id)),
    [fuentes, guardar],
  );

  return { fuentes, cargado, anadir, quitar };
}
