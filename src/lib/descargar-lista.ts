import type { PaqueteCanales } from "./canales-empaquetados";

const ESPERAS = [1000, 3000, 8000];

/** Mantiene el recorte mientras vuelve la red. Una sola descarga vigente por pantalla. */
export function descargarLista(
  recibir: (lista: PaqueteCanales) => void,
  agotada: () => void,
  red: EventTarget = window,
) {
  let terminado = false;
  let intento = 0;
  let reloj: ReturnType<typeof setTimeout> | undefined;
  let cancelarPeticion: (() => void) | undefined;

  function cerrar() {
    terminado = true;
    clearTimeout(reloj);
    cancelarPeticion?.();
    red.removeEventListener("online", reconectar);
  }

  function reconectar() {
    if (terminado || cancelarPeticion) return;
    clearTimeout(reloj);
    intento = 0;
    void pedir();
  }

  async function pedir() {
    const control = typeof AbortController === "function" ? new AbortController() : null;
    let vigente = true;
    cancelarPeticion = () => {
      vigente = false;
      control?.abort();
    };

    function fallo(esperaMinima = 0) {
      if (!vigente) return;
      clearTimeout(reloj);
      cancelarPeticion?.();
      cancelarPeticion = undefined;
      const espera = ESPERAS[intento++];
      if (espera === undefined) agotada();
      else reloj = setTimeout(pedir, Math.max(espera, esperaMinima));
    }

    // El reloj también funciona en teles antiguas sin AbortController.
    reloj = setTimeout(fallo, 15_000);
    let lista: PaqueteCanales;
    try {
      const respuesta = await fetch("/api/canales", control ? { signal: control.signal } : {});
      if (!vigente) return;
      if (!respuesta.ok) {
        const segundos = Number(respuesta.headers.get("Retry-After"));
        return fallo(Number.isFinite(segundos) ? segundos * 1000 : 0);
      }
      lista = await respuesta.json();
      if (!vigente) return;
      if (!Array.isArray(lista?.canales) || !lista.canales.length || lista.recorte ||
          lista.total !== lista.canales.length || !Array.isArray(lista.categorias) ||
          !Array.isArray(lista.cuentas)) return fallo();
    } catch {
      return fallo();
    }
    cancelarPeticion = undefined;
    cerrar();
    recibir(lista);
  }

  red.addEventListener("online", reconectar);
  void pedir();
  return cerrar;
}
