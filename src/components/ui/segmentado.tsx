"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { unir, type Tamano } from "./clases";
import { indiceSiguiente } from "./teclas";

/**
 * Todas las opciones a la vista. Las flechas mueven el foco, no la elección (OK elige):
 * pasar por «Muy grande» no puede agrandar la app a mitad de camino.
 */

export interface OpcionSegmentado<T extends string> {
  valor: T;
  etiqueta: ReactNode;
  /** Nombre para el lector cuando la etiqueta no es texto (un icono, una «A»). */
  nombre?: string;
  deshabilitada?: boolean;
}

interface SegmentadoProps<T extends string> {
  /** Nombre del grupo para el lector. Si hay un título visible, usa `aria-labelledby`. */
  etiqueta?: string;
  "aria-labelledby"?: string;
  opciones: readonly OpcionSegmentado<T>[];
  valor: T;
  onCambio: (valor: T) => void;
  tamano?: Tamano;
  /** Las opciones se reparten todo el ancho disponible. */
  anchoCompleto?: boolean;
  className?: string;
  id?: string;
}

export function Segmentado<T extends string>({
  etiqueta,
  opciones,
  valor,
  onCambio,
  tamano = "md",
  anchoCompleto,
  className,
  id,
  ...aria
}: SegmentadoProps<T>) {
  const grupo = useRef<HTMLDivElement>(null);

  const alPulsarTecla = (evento: KeyboardEvent<HTMLButtonElement>, indice: number) => {
    const destino = indiceSiguiente(indice, opciones.length, evento.key);
    // En el borde (o con ↑/↓) la flecha no es nuestra: sigue su camino hasta
    // `use-spatial-nav`, que lleva el foco al control de al lado.
    if (destino === null) return;
    const botones = grupo.current?.querySelectorAll<HTMLButtonElement>("[role='radio']");
    const boton = botones?.[destino];
    if (!boton || boton.disabled) return;
    // Sin `stopPropagation`: `useRemoteInput` también escucha y es quien pone `data-input="dpad"`.
    evento.preventDefault();
    boton.focus();
  };

  return (
    <div
      ref={grupo}
      id={id}
      role="radiogroup"
      aria-label={etiqueta}
      {...aria}
      className={unir("ui-segmentado", anchoCompleto && "is-ancho", className)}
      data-tamano={tamano}
    >
      {opciones.map((opcion, indice) => {
        const elegida = opcion.valor === valor;
        return (
          <button
            key={opcion.valor}
            type="button"
            role="radio"
            data-nav="button"
            aria-checked={elegida}
            aria-label={opcion.nombre}
            tabIndex={elegida ? 0 : -1}
            disabled={opcion.deshabilitada}
            className="ui ui-segmento"
            onClick={() => {
              if (!elegida) onCambio(opcion.valor);
            }}
            onKeyDown={(evento) => alPulsarTecla(evento, indice)}
          >
            {opcion.etiqueta}
          </button>
        );
      })}
    </div>
  );
}
