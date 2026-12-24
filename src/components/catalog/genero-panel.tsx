"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { useGridNavigation } from "@/hooks/use-grid-navigation";
import { esTeclaAtras } from "@/hooks/use-spatial-nav";
import type { TmdbGenre } from "@/lib/catalog/tmdb";

/**
 * El género detrás de un botón: sueltos eran ~26 pulsaciones de mando hasta el contenido.
 * Una rejilla la recorre bien `useGridNavigation`. Siguen siendo enlaces.
 */
export function GeneroPanel({
  generos,
  activo,
  hrefDe,
}: {
  generos: TmdbGenre[];
  /** El género seleccionado, o `null` para «todos». */
  activo: number | null;
  /** La URL de cada género. La arma quien nos monta, que sabe del resto de filtros. */
  hrefDe: (genero: number | null) => string;
}) {
  const [abierto, setAbierto] = useState(false);
  const disparador = useRef<HTMLButtonElement | null>(null);

  const nombre = generos.find((genero) => genero.id === activo)?.name ?? "Todos los géneros";

  const cerrar = useCallback(() => {
    setAbierto(false);
    // El foco vuelve de donde salió. Sin esto, con un mando se queda en la
    // nada y las flechas dejan de responder.
    disparador.current?.focus();
  }, []);

  return (
    <>
      <button
        ref={disparador}
        type="button"
        data-nav="button"
        className={`catalogo-chip ${activo !== null ? "is-active" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        onClick={() => setAbierto((previo) => !previo)}
      >
        {nombre}
        <ChevronDown aria-hidden="true" className="catalogo-chip-flecha" />
      </button>

      {abierto && (
        <PanelAbierto
          generos={generos}
          activo={activo}
          hrefDe={hrefDe}
          onCerrar={cerrar}
          onElegir={() => setAbierto(false)}
        />
      )}
    </>
  );
}

/**
 * Componente aparte y no `{abierto && …}`: `useGridNavigation` engancha su escucha al
 * montar, y montado con el panel cerrado la ref era `null` y las flechas no iban.
 */
function PanelAbierto({
  generos,
  activo,
  hrefDe,
  onCerrar,
  onElegir,
}: {
  generos: TmdbGenre[];
  activo: number | null;
  hrefDe: (genero: number | null) => string;
  onCerrar: () => void;
  onElegir: () => void;
}) {
  const panel = useRef<HTMLDivElement | null>(null);
  useGridNavigation(panel, "[data-nav]");

  useEffect(() => {
    const nodo = panel.current;

    // Al abrir, el foco entra en el género activo —o en el primero—, y no en
    // donde caiga el orden del DOM.
    const id = window.setTimeout(() => {
      const objetivo =
        nodo?.querySelector<HTMLElement>("[aria-current='true']") ??
        nodo?.querySelector<HTMLElement>("[data-nav]");
      objetivo?.focus();
    }, 30);

    /** Atrás cierra solo el panel, esté donde esté el foco: en captura, antes que `NavegacionCatalogo`. */
    const alPulsar = (evento: KeyboardEvent) => {
      if (!esTeclaAtras(evento) && evento.key !== "Backspace") return;
      evento.preventDefault();
      evento.stopPropagation();
      onCerrar();
    };
    window.addEventListener("keydown", alPulsar, true);

    return () => {
      window.clearTimeout(id);
      window.removeEventListener("keydown", alPulsar, true);
    };
  }, [onCerrar]);

  return (
    <div className="genero-velo" onClick={onCerrar} role="presentation">
      <div
        ref={panel}
        className="genero-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Elegir género"
        // El clic dentro no debe cerrar; el de fuera, sí.
        onClick={(evento) => evento.stopPropagation()}
      >
        <div className="genero-panel-cabecera">
          <h2>Género</h2>
          <button
            type="button"
            data-nav="button"
            className="genero-panel-cerrar"
            aria-label="Cerrar"
            onClick={onCerrar}
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <div className="genero-rejilla">
          <Link
            data-nav="button"
            href={hrefDe(null)}
            aria-current={activo === null ? "true" : undefined}
            className={`catalogo-chip ${activo === null ? "is-active" : ""}`}
            onClick={onElegir}
          >
            Todos los géneros
          </Link>
          {generos.map((genero) => (
            <Link
              key={genero.id}
              data-nav="button"
              href={hrefDe(genero.id)}
              aria-current={activo === genero.id ? "true" : undefined}
              className={`catalogo-chip ${activo === genero.id ? "is-active" : ""}`}
              onClick={onElegir}
            >
              {genero.name}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
