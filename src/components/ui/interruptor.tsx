import type { ButtonHTMLAttributes, Ref } from "react";
import { unir } from "./clases";

/**
 * `<button role="switch">`: el OK del mando activa un botón de forma nativa.
 * El pomo va con `transform`, que no recalcula la maqueta en una tele de gama baja.
 */
type InterruptorProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "children"> & {
  activo: boolean;
  onCambio: (activo: boolean) => void;
  /** Nombre para el lector. Si hay un texto visible, mejor `aria-labelledby`. */
  etiqueta?: string;
  ref?: Ref<HTMLButtonElement>;
};

export function Interruptor({ activo, onCambio, etiqueta, className, onClick, ...resto }: InterruptorProps) {
  return (
    <button
      type="button"
      role="switch"
      data-nav="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      {...resto}
      className={unir("ui ui-interruptor", className)}
      onClick={(evento) => {
        onClick?.(evento);
        if (!evento.defaultPrevented) onCambio(!activo);
      }}
    >
      <span className="ui-interruptor-pista" aria-hidden="true">
        <span className="ui-interruptor-pomo" />
      </span>
    </button>
  );
}
