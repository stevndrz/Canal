/** Números como en Guatemala (`es-GT`): «6.5» y «4,816», no «6,5» como en España. */
const NOTA = new Intl.NumberFormat("es-GT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** «6.5»: una nota de TMDB (0–10) con un decimal. */
export function formatearNota(nota: number): string {
  return NOTA.format(nota);
}

/** «2 h 5 min», que es como se dice una duración, y no «125». */
export function formatearDuracion(minutos: number | null | undefined): string | null {
  if (!minutos || minutos <= 0) return null;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (!horas) return `${resto} min`;
  return resto ? `${horas} h ${resto} min` : `${horas} h`;
}
