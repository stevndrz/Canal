"use client";

import { useSyncExternalStore } from "react";
import { leerLocal, suscribirLocal } from "@/lib/almacen-local";

/** Lo guardado con esa clave, al día. `null` en el servidor y al hidratar: allí no se puede saber. */
export function useAlmacenLocal(clave: string): string | null {
  return useSyncExternalStore(
    suscribirLocal,
    () => leerLocal(clave),
    () => null,
  );
}
