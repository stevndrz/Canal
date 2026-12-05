import { esIPhone, esTelevisorUA } from "@/lib/dispositivo";

/**
 * Girar el Android a horizontal a pantalla completa (412×232 → 732×412). Ni iPhone, ni tele, ni
 * ratón, ni tableta, y solo tras conceder la pantalla completa. Nunca lanza.
 */
export async function girarAHorizontal(): Promise<void> {
  if (!puedeGirar()) return;
  const orientacion = screen.orientation as ScreenOrientation & {
    lock?: (tipo: "landscape") => Promise<void>;
  };
  try {
    await orientacion.lock?.("landscape");
  } catch {
    /* WebView del APK, iPadOS, Firefox…: se queda como está */
  }
}

/** En todas las salidas (también el gesto Atrás de Android), o queda girado en Inicio. */
export function soltarOrientacion(): void {
  try {
    screen.orientation?.unlock?.();
  } catch {
    /* sin bloqueo que soltar */
  }
}

/** Las guardas de `girarAHorizontal`, sueltas para poder probarlas. */
export function puedeGirar(): boolean {
  if (typeof window === "undefined" || typeof screen === "undefined") return false;
  if (esIPhone()) return false;
  if (esTelevisorUA(navigator.userAgent) || document.documentElement.dataset.pantalla === "tv") {
    return false;
  }
  if (!window.matchMedia?.("(pointer: coarse)").matches) return false;
  // Un teléfono no pasa de 600 px por el lado corto; una tableta sí.
  if (Math.min(screen.width, screen.height) > 600) return false;
  const orientacion = screen.orientation as (ScreenOrientation & { lock?: unknown }) | undefined;
  if (typeof orientacion?.lock !== "function") return false;
  return Boolean(document.fullscreenElement);
}
