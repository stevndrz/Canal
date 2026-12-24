/**
 * ¿Contesta nuestro servidor? Se pregunta antes de recargar: sin red, recargar acaba en la página
 * de error del navegador, y en una tele de ahí no se vuelve. `navigator.onLine` no basta: con la
 * wifi puesta y el internet caído dice que sí hay.
 */
export function hayRed(plazoMs = 6000): Promise<boolean> {
  return new Promise((resolver) => {
    const reloj = setTimeout(() => resolver(false), plazoMs);
    const contestar = (hay: boolean) => {
      clearTimeout(reloj);
      resolver(hay);
    };
    // Vale cualquier respuesta, también un error del servidor: lo que se mira es el camino.
    fetch("/icon.svg", { method: "HEAD", cache: "no-store" }).then(
      () => contestar(true),
      () => contestar(false),
    );
  });
}
