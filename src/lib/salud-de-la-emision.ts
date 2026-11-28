/**
 * Solo el CAMBIO de salud entre dos lecturas: como condición sobre el estado actual, un caído
 * escribía y reordenaba en cada render. Fuera del componente para poder probarlo.
 */

/** Lo poco que hace falta saber de una lectura del reproductor. */
export interface LecturaDeSalud {
  streamError: boolean;
  isPlaying: boolean;
}

/** `"cayo"`, `"revivio"` o `null`. Sin lectura previa solo cuenta el error: reproducir al montar es lo normal. */
export function cambioDeSalud(
  previo: LecturaDeSalud | undefined,
  siguiente: LecturaDeSalud,
): "cayo" | "revivio" | null {
  if (siguiente.streamError) {
    // Solo el flanco: si ya estaba en error, no hay nada nuevo que contar.
    return previo?.streamError ? null : "cayo";
  }

  // Salir del error también es una noticia: el canal volvió.
  if (previo?.streamError) return siguiente.isPlaying ? "revivio" : null;

  if (!previo) return null;
  return siguiente.isPlaying && !previo.isPlaying ? "revivio" : null;
}
