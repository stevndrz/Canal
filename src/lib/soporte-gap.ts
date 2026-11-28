/**
 * `gap` en flex es de Chromium 84: en las teles de casa (webOS 4-6, Tizen 4-6) vale cero.
 * `@supports` miente (vale para grid), así que se mide.
 */
export function soportaGapEnFlex(documento: Document): boolean {
  const cuerpo = documento.body;
  // Sin cuerpo no se mide: se dice que sí, porque el respaldo solo añade márgenes.
  if (!cuerpo) return true;

  const caja = documento.createElement("div");
  caja.style.display = "flex";
  caja.style.gap = "1px";
  // Fuera de la vista y sin afectar a la maquetación de nadie.
  caja.style.position = "absolute";
  caja.style.visibility = "hidden";
  caja.appendChild(documento.createElement("div"));
  caja.appendChild(documento.createElement("div"));

  cuerpo.appendChild(caja);
  // Dos hijos vacíos y un hueco de 1px: con soporte el contenido mide 1px, sin
  // soporte mide 0.
  const soporta = caja.scrollWidth === 1;
  cuerpo.removeChild(caja);

  return soporta;
}
