/**
 * Cerrar la app en la tele cuando no hay adónde volver: si no, hay que apagarla (y Samsung lo
 * exige). Se prueba cada plataforma; en un navegador, no hacer nada.
 */

/** Lo que cada plataforma inyecta en `window`; ninguna viene con tipos. */
interface VentanaDeTelevisor {
  tizen?: {
    application?: {
      getCurrentApplication?: () => { exit?: () => void } | undefined;
    };
  };
  webOS?: { platformBack?: () => void };
  /** Puente de la cáscara de Android: Android no da a la página otra forma de cerrar la app. */
  CanalCasaAndroid?: { salir?: () => void };
}

/** En la cáscara de Android, Atrás llega siempre (`MainActivity`); en una Samsung, no. */
export function enLaAppDeAndroid(): boolean {
  if (typeof window === "undefined") return false;
  // El User-Agent también: la cáscara le añade «CanalCasa/» (`MainActivity.configurar`).
  return (
    Boolean((window as unknown as VentanaDeTelevisor).CanalCasaAndroid) ||
    /CanalCasa\//.test(navigator.userAgent)
  );
}

/** `true` si cerró algo; `false` = navegador, y la pantalla sigue como estaba. */
export function salirDeLaApp(): boolean {
  if (typeof window === "undefined") return false;
  const ventana = window as unknown as VentanaDeTelevisor;

  try {
    const actual = ventana.tizen?.application?.getCurrentApplication?.();
    if (actual?.exit) {
      actual.exit();
      return true;
    }
  } catch {
    /* El objeto existe pero el privilegio no: se sigue probando. */
  }

  try {
    if (ventana.webOS?.platformBack) {
      ventana.webOS.platformBack();
      return true;
    }
  } catch {
    /* Igual que arriba. */
  }

  try {
    if (ventana.CanalCasaAndroid?.salir) {
      ventana.CanalCasaAndroid.salir();
      return true;
    }
  } catch {
    /* Igual que arriba. */
  }

  return false;
}
