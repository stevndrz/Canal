/** La extensión de una URL, en un solo sitio (había tres copias). Se comparte esto, no los vocabularios. */

/** Sin consulta ni ancla: los enlaces firmados llevan la firma detrás (`.mp4?token=…`). */
export function extensionDe(url: string): string {
  const ruta = url.toLowerCase().split("?")[0].split("#")[0];
  const punto = ruta.lastIndexOf(".");
  const barra = ruta.lastIndexOf("/");
  // El punto tiene que ir después de la última barra: si no, es parte del
  // dominio (`https://cdn.ejemplo.com/canal`) y no una extensión.
  if (punto < 0 || punto < barra) return "";
  return ruta.slice(punto + 1);
}
