"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from "react";

/**
 * Carril con flechas solo cuando hay a dónde ir; dos pieles, una mecánica.
 * Sin `data-nav`: con mando el carril sigue al foco; las flechas son para ratón y táctil.
 */

/** Margen para no encender una flecha por un píxel de resto. */
const HOLGURA = 6;

/** Cuánto avanza cada pulsación: casi una pantalla, con un mínimo utilizable. */
function pasoDe(node: HTMLElement): number {
  return Math.max(220, node.clientWidth * 0.82);
}

/** Si hay recorrido a cada lado, y cómo recorrerlo. */
function useDesplazamiento(hijos: ReactNode) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [puedeAntes, setPuedeAntes] = useState(false);
  const [puedeDespues, setPuedeDespues] = useState(false);

  const medir = useCallback(() => {
    const node = ref.current;
    if (!node) return;
    setPuedeAntes(node.scrollLeft > HOLGURA);
    setPuedeDespues(node.scrollLeft < node.scrollWidth - node.clientWidth - HOLGURA);
  }, []);

  const desplazar = useCallback((sentido: -1 | 1) => {
    const node = ref.current;
    if (node) node.scrollBy({ left: sentido * pasoDe(node), behavior: "smooth" });
  }, []);

  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;

    medir();
    node.addEventListener("scroll", medir, { passive: true });

    /** Sin `ResizeObserver` (Chromium < 64: Tizen 4, webOS 4) lanzaba y tumbaba la portada entera. */
    const observador = typeof ResizeObserver !== "undefined" ? new ResizeObserver(medir) : null;
    if (observador) observador.observe(node);
    else window.addEventListener("resize", medir);

    // Las imágenes llegan después del primer render y cambian el ancho total.
    const tardio = window.setTimeout(medir, 250);

    return () => {
      window.clearTimeout(tardio);
      node.removeEventListener("scroll", medir);
      if (observador) observador.disconnect();
      else window.removeEventListener("resize", medir);
    };
  }, [medir, hijos]);

  return { ref, puedeAntes, puedeDespues, desplazar };
}

function Flecha({
  sentido,
  activa,
  etiqueta,
  className,
  onClick,
}: {
  sentido: -1 | 1;
  activa: boolean;
  etiqueta: string;
  className: string;
  onClick: () => void;
}) {
  const Icono = sentido === -1 ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      className={className}
      onClick={onClick}
      disabled={!activa}
      aria-label={`Desplazar ${etiqueta} a la ${sentido === -1 ? "izquierda" : "derecha"}`}
    >
      <Icono size={24} />
    </button>
  );
}

/**
 * Sin blur ni `transition-all`: son muchas en Inicio. `[@media(hover:none)]:hidden`
 * aquí porque la regla de `shell.css` pierde contra el `grid` de Tailwind.
 */
const FLOTANTE =
  "rail-arrow [@media(hover:none)]:hidden absolute top-1/2 z-20 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/80 text-white shadow-lg transition-[border-color,transform] duration-200 hover:scale-110 hover:border-white/30";

export function RailScroller({
  children,
  className,
  ariaLabel,
  overlay,
  trackProps,
  containerClassName,
}: {
  children: ReactNode;
  className: string;
  ariaLabel: string;
  /** Flechas flotando sobre las fichas, para el carrusel de pósters. */
  overlay?: boolean;
  /** `role`/`aria-*` del propio carril de scroll (p. ej. un `tablist`). */
  trackProps?: HTMLAttributes<HTMLDivElement>;
  /** Clase extra en el envoltorio (flechas + carril), para engancharle CSS propio. */
  containerClassName?: string;
}) {
  const { ref, puedeAntes, puedeDespues, desplazar } = useDesplazamiento(children);

  /* Sin `data-nav`: el mando lo elegía como destino y se atascaba, `.focus()` en un div no hace nada. */
  const pista = (
    <div ref={ref} className={className} {...trackProps}>
      {children}
    </div>
  );

  const flechas = overlay
    ? {
        contenedor: `relative group ${containerClassName ?? ""}`.trim(),
        antes: `${FLOTANTE} left-2 ${puedeAntes ? "opacity-100" : "pointer-events-none opacity-0"}`,
        despues: `${FLOTANTE} right-2 ${puedeDespues ? "opacity-100" : "pointer-events-none opacity-0"}`,
      }
    : {
        contenedor:
          `rail-scroll-shell ${puedeAntes ? "can-prev" : ""} ${puedeDespues ? "can-next" : ""} ${containerClassName ?? ""}`.trim(),
        antes: "rail-arrow rail-arrow-left",
        despues: "rail-arrow rail-arrow-right",
      };

  return (
    <div className={flechas.contenedor}>
      <Flecha
        sentido={-1}
        activa={puedeAntes}
        etiqueta={ariaLabel}
        className={flechas.antes}
        onClick={() => desplazar(-1)}
      />
      {pista}
      <Flecha
        sentido={1}
        activa={puedeDespues}
        etiqueta={ariaLabel}
        className={flechas.despues}
        onClick={() => desplazar(1)}
      />
    </div>
  );
}
