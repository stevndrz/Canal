"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clapperboard, Link2, RotateCw, Tv } from "lucide-react";
import { esTelevisorUA } from "@/lib/dispositivo";
import type { EstadoCatalogo } from "@/lib/catalog/estado";

/**
 * Cine y series sin catálogo: lo que sí funciona (la tele, Mi enlace) en vez de jerga.
 * `no-disponible` ofrece reintentar; `sin-configurar` no, porque no se arregla así.
 */
export function PortadaBienvenida({
  estado,
  aviso,
}: {
  estado: Exclude<EstadoCatalogo, "listo">;
  /** Una banda técnica para quien desarrolla. En producción no llega. */
  aviso?: ReactNode;
}) {
  const router = useRouter();
  const primario = useRef<HTMLAnchorElement | null>(null);
  const [reintentando, setReintentando] = useState(false);

  /**
   * Con mando, foco inicial en «Ver la tele en directo», solo si nada lo tiene ya
   * (`<Activity>` puede devolverlo donde estaba). Con dedo o ratón no.
   */
  useEffect(() => {
    const esMando =
      document.documentElement.dataset.input === "dpad" || esTelevisorUA(navigator.userAgent);
    const libre = !document.activeElement || document.activeElement === document.body;
    if (esMando && libre) primario.current?.focus({ preventScroll: true });
  }, []);

  /** Un solo `refresh` por pulsación; el botón se apaga mientras tanto. */
  const reintentar = () => {
    if (reintentando) return;
    setReintentando(true);
    router.refresh();
    // `refresh` no devuelve promesa: si TMDB sigue caído, la página se pinta
    // igual y el botón tiene que volver a estar disponible.
    window.setTimeout(() => setReintentando(false), 4000);
  };

  const sinConfigurar = estado === "sin-configurar";

  return (
    <section className="portada-cine" aria-labelledby="portada-cine-titulo">
      <span className="portada-cine-icono" aria-hidden="true">
        <Clapperboard />
      </span>

      <p className="portada-cine-antetitulo">Cine y series</p>
      <h1 className="portada-cine-titulo" id="portada-cine-titulo">
        {sinConfigurar
          ? "Las películas y series llegan pronto"
          : "Ahora mismo no podemos mostrar películas ni series"}
      </h1>
      <p className="portada-cine-texto">
        {sinConfigurar
          ? "Mientras tanto, puedes ver la tele en directo o abrir un vídeo con tu propio enlace."
          : "Suele arreglarse solo en unos minutos. La tele en directo funciona como siempre."}
      </p>

      <div className="portada-cine-acciones">
        <Link
          ref={primario}
          href="/?vista=canales"
          className="primary portada-cine-boton"
          data-nav="button"
        >
          <Tv aria-hidden="true" />
          Ver la tele en directo
        </Link>

        {sinConfigurar ? (
          <Link href="/?vista=fuente" className="secondary portada-cine-boton" data-nav="button">
            <Link2 aria-hidden="true" />
            Abrir Mi enlace
          </Link>
        ) : (
          <button
            type="button"
            className="secondary portada-cine-boton"
            data-nav="button"
            onClick={reintentar}
            aria-disabled={reintentando}
          >
            <RotateCw aria-hidden="true" className={reintentando ? "portada-cine-girando" : undefined} />
            {reintentando ? "Intentando…" : "Volver a intentar"}
          </button>
        )}
      </div>

      {aviso}
    </section>
  );
}
