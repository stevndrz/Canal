"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { esTeclaAtras } from "@/hooks/use-spatial-nav";
import { Boton, type VarianteBoton } from "./boton";
import type { Tamano } from "./clases";

/**
 * Lo irreversible en dos pasos: el primer OK pregunta con el foco en «No», para que un OK
 * de más no borre nada. En línea y no en diálogo, que apagaría `use-spatial-nav`.
 */

interface ConfirmacionProps {
  /** El texto del botón en reposo: «Borrar todos». */
  children: ReactNode;
  /** La pregunta, con la cifra: «¿Borrar 12 favoritos?». */
  pregunta: ReactNode;
  onConfirmar: () => void;
  textoSi?: string;
  textoNo?: string;
  /** Cómo se ve el botón en reposo. «Sí» va siempre en peligro. */
  variante?: VarianteBoton;
  tamano?: Tamano;
  icono?: ReactNode;
  disabled?: boolean;
}

export function Confirmacion({
  children,
  pregunta,
  onConfirmar,
  textoSi = "Sí, borrar",
  textoNo = "No",
  variante = "secundario",
  tamano = "md",
  icono,
  disabled,
}: ConfirmacionProps) {
  const [preguntando, setPreguntando] = useState(false);
  const idPregunta = useId();
  const botonInicial = useRef<HTMLButtonElement>(null);
  const botonNo = useRef<HTMLButtonElement>(null);
  // Adónde va el foco tras el cambio de paso. Se decide al pulsar y se aplica
  // después de pintar: el botón de destino todavía no existe en el clic.
  const focoPendiente = useRef<"no" | "inicial" | null>(null);

  useEffect(() => {
    if (focoPendiente.current === "no") botonNo.current?.focus();
    if (focoPendiente.current === "inicial") botonInicial.current?.focus();
    focoPendiente.current = null;
  }, [preguntando]);

  const cerrar = () => {
    focoPendiente.current = "inicial";
    setPreguntando(false);
  };

  if (!preguntando) {
    return (
      <Boton
        ref={botonInicial}
        variante={variante}
        tamano={tamano}
        icono={icono}
        // `aria-disabled` y no `disabled`: un botón nativo deshabilitado suelta el foco a <body>.
        aria-disabled={disabled || undefined}
        onClick={() => {
          if (disabled) return;
          focoPendiente.current = "no";
          setPreguntando(true);
        }}
      >
        {children}
      </Boton>
    );
  }

  return (
    <div
      role="group"
      aria-labelledby={idPregunta}
      className="ui-confirmacion"
      onBlur={(evento) => {
        // Si el foco sale, la pregunta se retira. Solo con `relatedTarget`: Safari no enfoca al tocar
        // y cerrar aquí se comería el toque en «Sí».
        const destino = evento.relatedTarget as Node | null;
        if (destino && !evento.currentTarget.contains(destino)) setPreguntando(false);
      }}
      onKeyDown={(evento) => {
        // Atrás cancela la pregunta antes de que el hook de navegación la
        // use para salir de la vista: se para aquí mismo.
        if (esTeclaAtras(evento)) {
          evento.preventDefault();
          evento.stopPropagation();
          cerrar();
        }
      }}
    >
      <span id={idPregunta} className="ui-confirmacion-pregunta" aria-live="polite">
        {pregunta}
      </span>
      <span className="ui-confirmacion-botones">
        <Boton
          variante="peligro"
          tamano={tamano}
          onClick={() => {
            onConfirmar();
            cerrar();
          }}
        >
          {textoSi}
        </Boton>
        <Boton ref={botonNo} variante="secundario" tamano={tamano} onClick={cerrar}>
          {textoNo}
        </Boton>
      </span>
    </div>
  );
}
