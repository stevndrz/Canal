import { PATRON_TELEVISOR } from "@/lib/dispositivo";

/** Tamaño de texto del aparato: `data-texto` en <html> → `--escala-texto`, que escala toda la app. */
export type TamanoTexto = "normal" | "grande" | "enorme";

export const TAMANOS_TEXTO: readonly TamanoTexto[] = ["normal", "grande", "enorme"];

export const CLAVE_TAMANO_TEXTO = "canalcasa:texto";

export function leerTamanoTexto(): TamanoTexto {
  try {
    const guardado = localStorage.getItem(CLAVE_TAMANO_TEXTO);
    return guardado === "grande" || guardado === "enorme" ? guardado : "normal";
  } catch {
    return "normal";
  }
}

export function aplicarTamanoTexto(tamano: TamanoTexto) {
  const raiz = document.documentElement;
  if (tamano === "normal") delete raiz.dataset.texto;
  else raiz.dataset.texto = tamano;
  try {
    if (tamano === "normal") localStorage.removeItem(CLAVE_TAMANO_TEXTO);
    else localStorage.setItem(CLAVE_TAMANO_TEXTO, tamano);
  } catch {
    // Modo privado o almacenamiento bloqueado: vale para esta visita.
  }
  window.dispatchEvent(new Event(EVENTO_TAMANO_TEXTO));
}

const EVENTO_TAMANO_TEXTO = "canalcasa:texto";

/** Para `useSyncExternalStore`: avisa al cambiar aquí o en otra pestaña. */
export function suscribirTamanoTexto(avisar: () => void) {
  window.addEventListener(EVENTO_TAMANO_TEXTO, avisar);
  window.addEventListener("storage", avisar);
  return () => {
    window.removeEventListener(EVENTO_TAMANO_TEXTO, avisar);
    window.removeEventListener("storage", avisar);
  };
}

/** En línea en <head> y no un efecto: después de pintar, toda la pantalla de la tele saltaría de tamaño. */
export const GUION_ARRANQUE_PANTALLA = `(function(){var d=document.documentElement;try{if(${PATRON_TELEVISOR.toString()}.test(navigator.userAgent))d.setAttribute("data-pantalla","tv");var t=localStorage.getItem(${JSON.stringify(CLAVE_TAMANO_TEXTO)});if(t==="grande"||t==="enorme")d.setAttribute("data-texto",t);}catch(e){}})();`;
