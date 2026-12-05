"use client";

import { useState } from "react";
import type { ResolvedCatalogItem } from "@/lib/catalog/types";
import { HeroDestacado } from "./hero-destacado";

export interface Destacado {
  item: ResolvedCatalogItem;
  trailerUrl: string | null;
  logoUrl: string | null;
}

/**
 * Varios destacados con puntos. Nunca cambia solo: movería el fondo mientras se lee
 * y se llevaría el botón del mando.
 */
export function HeroCarrusel({ destacados }: { destacados: Destacado[] }) {
  const [actual, setActual] = useState(0);
  const elegido = destacados[Math.min(actual, destacados.length - 1)];
  if (!elegido) return null;

  const puntos =
    destacados.length > 1 ? (
      <div className="hero-puntos" role="group" aria-label="Elegir destacado" data-nav-grupo>
        {destacados.map((d, i) => (
          <button
            key={d.item.id}
            type="button"
            data-nav="button"
            className={`hero-punto ${i === actual ? "is-actual" : ""}`}
            aria-pressed={i === actual}
            aria-label={`Destacado ${i + 1} de ${destacados.length}: ${d.item.title}`}
            title={d.item.title}
            onClick={() => setActual(i)}
          >
            <span aria-hidden="true" />
          </button>
        ))}
      </div>
    ) : null;

  return (
    // Sin `key` por título: remontar el héroe perdería el foco del mando en el punto pulsado.
    <HeroDestacado
      item={elegido.item}
      trailerUrl={elegido.trailerUrl}
      logoUrl={elegido.logoUrl}
      pie={puntos}
    />
  );
}
