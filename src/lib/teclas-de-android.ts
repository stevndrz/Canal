/**
 * Android no entrega a la página Atrás ni Volumen +: la app los fabrica y los lanza en `window`
 * (`MainActivity.kt`). Ahí la captura no sirve —saltan todos los oyentes de `window`, por orden de
 * registro— y un Atrás cerraba la guía Y además salía a Inicio. Se relanzan desde el elemento con
 * foco, como cualquier tecla, y así vale el mismo código que en Samsung y en el PC.
 */
export function relanzarDesdeElFoco(evento: KeyboardEvent): void {
  if (evento.target !== window) return;
  evento.stopImmediatePropagation();

  const { key, code, keyCode } = evento;
  const tecla = new KeyboardEvent(evento.type, { key, code, keyCode, bubbles: true, cancelable: true });
  const sigue = (document.activeElement ?? document.body).dispatchEvent(tecla);
  // Para que la app sepa que la página la atendió.
  if (!sigue) evento.preventDefault();
}
