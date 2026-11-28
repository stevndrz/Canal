/**
 * Marcador del mismo tamaño mientras carga. En su propio archivo: en `live-card.tsx`
 * arrastraría los motores de vídeo al bundle inicial y anularía el `dynamic`.
 */
export function LiveCardSkeleton() {
  return (
    <section className="live-card" aria-hidden="true">
      <div className="live-card-marco">
        <div className="live-card-video is-cargando" />
      </div>
    </section>
  );
}
