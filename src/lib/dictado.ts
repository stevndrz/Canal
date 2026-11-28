/** Decisiones puras del dictado, para probarlas sin micrófono. Si no va a funcionar, el botón no existe. */

/** Lo poco que se necesita del API del navegador para saber si se puede. */
export interface EntornoDeVoz {
  /** El constructor estándar, cuando existe. */
  SpeechRecognition?: unknown;
  /** El de WebKit, que es el que traen casi todos los que lo traen. */
  webkitSpeechRecognition?: unknown;
  /** `navigator.mediaDevices`, ausente fuera de un origen seguro. */
  mediaDevices?: unknown;
}

/** Español latino: con `es-ES` tropieza con los nombres propios y el seseo. */
export const IDIOMA = "es-419";

/** Hace falta el motor y el micrófono: por `http:` no hay `mediaDevices`. */
export function hayDictado(entorno: EntornoDeVoz | undefined): boolean {
  if (!entorno) return false;
  const hayMotor = Boolean(entorno.SpeechRecognition ?? entorno.webkitSpeechRecognition);
  return hayMotor && Boolean(entorno.mediaDevices);
}

/** El constructor que toque, o nada. El estándar primero. */
export function motorDeDictado(entorno: EntornoDeVoz | undefined): unknown | null {
  if (!hayDictado(entorno)) return null;
  return entorno!.SpeechRecognition ?? entorno!.webkitSpeechRecognition ?? null;
}

/** Fuera la puntuación de los extremos (el punto final estropea la búsqueda), no la de dentro («Dr. Who»). */
export function limpiarDictado(texto: string): string {
  return texto
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.,;:¿?¡!]+/, "")
    .replace(/[.,;:]+$/, "")
    .trim();
}

/** Uno se arregla repitiendo y otro en los ajustes: el código del navegador no lo dice. */
export function mensajeDeError(codigo: string): string {
  switch (codigo) {
    case "not-allowed":
    case "service-not-allowed":
      return "El navegador no dio permiso para usar el micrófono. Se puede conceder desde sus ajustes.";
    case "no-speech":
      return "No se escuchó nada. Prueba otra vez, más cerca del micrófono.";
    case "audio-capture":
      return "No se encontró ningún micrófono en este aparato.";
    case "network":
      return "El reconocimiento de voz necesita conexión y no la hubo.";
    case "aborted":
      // Cancelar no es un error que merezca un aviso, igual que cerrar el
      // selector de pantallas en `cast.ts`.
      return "";
    default:
      return "No se pudo escuchar. Puedes escribirlo con el teclado.";
  }
}
