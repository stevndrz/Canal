"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { FuentePropia } from "@/lib/fuente-propia/types";
import { claseDeUrl, tituloDesdeUrl, urlUtilizable } from "@/lib/fuente-propia/url";
import { guardarLocal, interpretarLista, leerLocal } from "@/lib/almacen-local";
import { useAlmacenLocal } from "@/hooks/use-almacen-local";

const CLAVE = "canalcasa:fuentes";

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

function interpretar(crudo: string | null): FuentePropia[] {
  return (interpretarLista<unknown>(crudo) ?? []).filter(esFuenteUtilizable);
}

const sinSuscripcion = () => () => {};

/** Los enlaces pegados en Mi enlace, en este aparato. */
export function useFuentes() {
  const crudo = useAlmacenLocal(CLAVE);
  const fuentes = useMemo(() => interpretar(crudo), [crudo]);
  /** `false` en el servidor y al hidratar: aún no se sabe si hay, y no se dice «no hay ninguno». */
  const cargado = useSyncExternalStore(sinSuscripcion, () => true, () => false);

  /** Recibe la URL ya resuelta: con un magnet la diferencia la resuelve `resolverFuente`. */
  const anadir = useCallback((url: string, titulo?: string, magnet?: string) => {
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
    guardarLocal(CLAVE, [nueva, ...interpretar(leerLocal(CLAVE)).filter((f) => f.url !== limpia)]);
    return nueva;
  }, []);

  const quitar = useCallback(
    (id: string) => guardarLocal(CLAVE, interpretar(leerLocal(CLAVE)).filter((fuente) => fuente.id !== id)),
    [],
  );

  return { fuentes, cargado, anadir, quitar };
}
