/** Talla del título por caracteres y no midiendo: sale bien en el primer fotograma, sin JS. */
export function largoDeTitulo(titulo: string): "xs" | "corto" | "medio" | "largo" {
  const n = titulo.trim().length;
  if (n <= 10) return "xs";
  if (n <= 18) return "corto";
  if (n <= 32) return "medio";
  return "largo";
}
