/**
 * URL apta para registros: las listas IPTV llevan la contraseña en la consulta. Se dejan host y
 * ruta y `?…` si había consulta; una URL inválida no se devuelve (podría ser la credencial).
 */
export function paraRegistro(url: string): string {
  try {
    const { protocol, hostname, port, pathname, search, username } = new URL(url);
    const puerto = port ? `:${port}` : "";
    // `usuario:clave@host` es la otra forma de meterla, y `origin` no la incluye.
    const credencial = username ? "[credencial]@" : "";
    return `${protocol}//${credencial}${hostname}${puerto}${pathname}${search ? "?…" : ""}`;
  } catch {
    return "[url no válida]";
  }
}
