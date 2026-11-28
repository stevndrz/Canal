"use client";

import { useLayoutEffect } from "react";
import { soportaGapEnFlex } from "@/lib/soporte-gap";

/**
 * Marca el documento si no hay `gap` en flexbox (ver `soporte-gap.ts`). Se asume que sí
 * lo hay para no hacer parpadear a los modernos; `useLayoutEffect` corre antes de pintar.
 */
export function SoporteHuecos() {
  useLayoutEffect(() => {
    if (soportaGapEnFlex(document)) return;
    document.documentElement.dataset.sinGap = "1";
  }, []);

  return null;
}
