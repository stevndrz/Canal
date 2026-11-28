import Link from "next/link";
import { RailScroller } from "@/components/media/rail-scroller";
import { tmdbImage } from "@/lib/catalog/tmdb";
import type { Plataforma } from "@/lib/catalog/plataformas";

/**
 * «Explorar por plataforma»: cada logo es un enlace (`?plataforma=8`) con lo que
 * tiene en Guatemala. Mismo esqueleto que los rieles, así que el mando es el de siempre.
 */
export function FilaPlataformas({
  plataformas,
  activa,
  hrefDe,
}: {
  plataformas: Plataforma[];
  activa: number | null;
  /** URL con esa plataforma elegida (o sin ninguna, con `null`). */
  hrefDe: (id: number | null) => string;
}) {
  return (
    <section className="rail rail-plataformas">
      <div className="rail-head">
        <h3>Explorar por plataforma</h3>
      </div>
      <RailScroller className="rail-strip" ariaLabel="Plataformas">
        {plataformas.map((p) => {
          const elegida = p.id === activa;
          return (
            <Link
              key={p.id}
              data-nav="tile"
              href={hrefDe(elegida ? null : p.id)}
              aria-current={elegida ? "true" : undefined}
              aria-label={elegida ? `${p.nombre}: elegida. Pulsa para ver todo el catálogo` : `Ver lo que hay en ${p.nombre}`}
              className={`plataforma ${elegida ? "is-elegida" : ""}`}
            >
              <img src={tmdbImage(p.logo, "w154") ?? ""} alt="" loading="lazy" decoding="async" />
              <span className="plataforma-nombre">{p.nombre}</span>
            </Link>
          );
        })}
      </RailScroller>
    </section>
  );
}
