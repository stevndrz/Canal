/**
 * ¿Toque en el vídeo o en un control? Si no, pulsar «Siguiente» también pausaría. Se mira el
 * ancestro porque el clic cae en el `<svg>`. Se verifica con Playwright, no con jsdom.
 */
const INTERACTIVO = [
  "button",
  "a",
  "input",
  "select",
  "textarea",
  "label",
  '[role="button"]',
  "[data-nav]",
  ".player-bar",
  ".guia",
  // El fondo de «Sin señal» no pausa nada. `.player-conectando` no va: no recibe toques.
  ".player-fallo",
].join(",");

export function esToqueEnElVideo(destino: EventTarget | null): boolean {
  if (!(destino instanceof Element)) return false;
  return !destino.closest(INTERACTIVO);
}
