"use client";

import { useRef } from "react";
import { MonitorPlay } from "lucide-react";
import { useGridNavigation } from "@/hooks/use-grid-navigation";

/**
 * Selector de servidor pegado al vídeo. Manual porque desde fuera de un iframe no se sabe
 * si cargó; numerados porque nadie en el sofá sabe qué es VidSrc.
 */
export function ServerPicker({
  providers,
  activeId,
  onSelect,
  /** Lo que se sabe del idioma; se muestra en la misma barra. */
  nota,
}: {
  /** Solo lo visible: los servidores pueden venir de varios sitios y aquí da igual de cuál. */
  providers: { id: string; label: string; subtitulos?: boolean; latino?: boolean }[];
  activeId: string;
  onSelect: (id: string) => void;
  nota?: React.ReactNode;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);
  useGridNavigation(listRef, "[data-server]");

  if (providers.length < 2) return null;

  return (
    <div className="servidores">
      <p className="servidores-titulo">
        <MonitorPlay aria-hidden="true" />
        ¿No se ve o está en otro idioma?
      </p>

      <div ref={listRef} className="servidores-lista" role="group" aria-label="Servidor de vídeo">
        {providers.map((provider) => {
          const activo = provider.id === activeId;
          return (
            <button
              key={provider.id}
              type="button"
              data-server
              data-nav="button"
              aria-pressed={activo}
              onClick={() => onSelect(provider.id)}
              className={`servidor ${activo ? "is-active" : ""}`}
            >
              {provider.label}
              {/* Cuál trae subtítulos, escrito en el botón.

                  Es lo primero que se busca, y sin decirlo «Servidor 2» no
                  significa nada: hubo que reordenarlos en televisor porque el
                  de los subtítulos no arranca ahí, y sin esta marca la persona
                  solo notaba que los había perdido, sin saber dónde buscarlos. */}
              {provider.latino && <span className="servidor-marca">Latino</span>}
              {provider.subtitulos && <span className="servidor-marca">Subtítulos</span>}
            </button>
          );
        })}
      </div>

      {nota && <div className="servidores-nota">{nota}</div>}
    </div>
  );
}
