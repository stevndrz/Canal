"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { esTeclaAtras } from "@/hooks/use-spatial-nav";
import { esTelevisorUA } from "@/lib/dispositivo";
import { EstadoVacio } from "./estado-vacio";
import { indiceSiguiente } from "./teclas";

/**
 * Pantalla de un solo mensaje (404, error), fuera del armazón: pone primer foco en la tele,
 * flechas entre acciones y Atrás a Inicio, o la tele quedaba sin salida.
 */
export function PantallaMensaje({
  icono,
  titulo,
  texto,
  acciones,
  alAtras,
}: {
  icono?: ReactNode;
  titulo: ReactNode;
  texto?: ReactNode;
  acciones: ReactNode;
  /** Qué hace Atrás. Por defecto, ir a Inicio. */
  alAtras?: () => void;
}) {
  const router = useRouter();
  const raiz = useRef<HTMLElement>(null);

  // En una ref: el efecto de teclado se monta una vez y no se pierde ninguna tecla.
  const atras = useRef(alAtras);
  useEffect(() => {
    atras.current = alAtras;
  }, [alAtras]);

  useEffect(() => {
    const destinos = () => [...(raiz.current?.querySelectorAll<HTMLElement>("[data-nav]") ?? [])];

    if (esTelevisorUA(navigator.userAgent)) destinos()[0]?.focus({ preventScroll: true });

    const alPulsar = (evento: KeyboardEvent) => {
      if (esTeclaAtras(evento)) {
        evento.preventDefault();
        if (atras.current) atras.current();
        else router.push("/");
        return;
      }
      const lista = destinos();
      if (lista.length === 0) return;
      const actual = lista.indexOf(document.activeElement as HTMLElement);
      if (actual === -1) {
        if (evento.key?.startsWith("Arrow")) {
          evento.preventDefault();
          lista[0].focus();
        }
        return;
      }
      const destino = indiceSiguiente(actual, lista.length, evento.key, "ambas");
      if (destino === null) return;
      evento.preventDefault();
      lista[destino].focus();
    };

    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [router]);

  return (
    <main ref={raiz} className="pantalla-mensaje">
      <EstadoVacio talla="pantalla" icono={icono} titulo={titulo} texto={texto} acciones={acciones} />
    </main>
  );
}
