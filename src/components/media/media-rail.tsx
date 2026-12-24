"use client";

import { Fragment } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { CardItem } from "@/lib/media-item";
import { MediaCard } from "./media-card";
import { RailScroller } from "./rail-scroller";

/** Fila de tarjetas: `posterMode` para el catálogo, `compacto` para el historial, que no ofrece nada. */
export function MediaRail({
  title,
  items,
  onOpen,
  onFocus,
  posterMode,
  apaisado,
  compacto,
  activeKey,
  count,
  href,
  verTodos,
}: {
  title: string;
  items: CardItem[];
  onOpen: (item: CardItem) => void;
  onFocus?: (item: CardItem) => void;
  posterMode?: boolean;
  /** Con `posterMode`: tarjetas 16:9 y menos por pantalla. La primera fila del catálogo. */
  apaisado?: boolean;
  compacto?: boolean;
  activeKey?: string | null;
  count?: string;
  /** Enlace del título («Acción» → todas las de Acción). Sin él, texto plano. */
  href?: string;
  /** «Ver los 27 ›» al final del riel: dice que hay más y es la parada natural del mando. */
  verTodos?: { total: number; de: string; onClick: () => void };
}) {
  // Un riel vacío no se anuncia: mejor que la fila no exista a que exista con
  // un hueco. Favoritos y Seguir viendo empiezan vacíos siempre.
  if (items.length === 0) return null;

  /** En modo póster el ancho lo pone el CSS (carteles enteros por pantalla); si no, va suelta. */
  const Envoltorio = posterMode ? "div" : Fragment;

  return (
    <section className={`rail ${posterMode ? "is-poster" : ""} ${apaisado ? "is-apaisado" : ""} ${compacto ? "is-compacto" : ""}`}>
      {/* El título a la izquierda y «Ver todo» a la derecha, como en
          cualquier tienda de cine: el enlace se ve como enlace —antes era el
          propio título con una flecha pequeña, y casi nadie lo descubría—. */}
      <div className="rail-head">
        <h3>{title}</h3>
        {count && <span>{count}</span>}
        {href && (
          <Link data-nav="button" href={href} className="rail-ver-todo" aria-label={`Ver todo: ${title}`}>
            Ver todo
            <ChevronRight aria-hidden="true" />
          </Link>
        )}
      </div>

      <RailScroller className="rail-strip" ariaLabel={title} overlay={posterMode}>
        {items.map((item) => (
          <Envoltorio key={item.key}>
            <MediaCard
              item={item}
              onOpen={onOpen}
              onFocus={onFocus}
              posterMode={posterMode}
              apaisada={apaisado}
              active={activeKey === item.key}
            />
          </Envoltorio>
        ))}
        {verTodos && (
          <button
            type="button"
            data-nav="tile"
            // `media-card` por el contrato del foco: es una ficha más del riel.
            className="media-card rail-ver-todos"
            onClick={verTodos.onClick}
            aria-label={`Ver los ${verTodos.total.toLocaleString("es-GT")} canales de ${verTodos.de}`}
          >
            <span className="rail-ver-todos-marco" aria-hidden="true">
              <span className="rail-ver-todos-cifra">{verTodos.total.toLocaleString("es-GT")}</span>
              <ChevronRight />
            </span>
            <span className="rail-ver-todos-texto" aria-hidden="true">
              Ver todos
            </span>
          </button>
        )}
      </RailScroller>
    </section>
  );
}
