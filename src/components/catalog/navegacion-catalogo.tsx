"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useRemoteInput, useSpatialNav } from "@/hooks/use-spatial-nav";
import { enLaAppDeAndroid } from "@/lib/salir-de-la-app";

/**
 * El mando fuera del shell: `/peliculas` y las fichas no viven en `Dashboard` y las
 * flechas no hacían nada. Atrás vuelve al inicio salvo que se pase `onBack`.
 */
export function NavegacionCatalogo({
  children,
  subirAlAbrir = false,
  onBack,
}: {
  children: ReactNode;
  /**
   * Subir al entrar en una ficha: el enrutador conserva el scroll y abría por la mitad.
   * En el catálogo no: volver tiene que dejarte donde estabas.
   */
  subirAlAbrir?: boolean;
  /** Atrás propio: el modo cine lo necesita para cerrarse antes de salir de la página. */
  onBack?: () => void;
}) {
  const router = useRouter();
  const raiz = useRef<HTMLDivElement | null>(null);

  /** Antes de pintar, para no ver el salto; solo al montar (cambiar de temporada no sube). */
  useLayoutEffect(() => {
    if (subirAlAbrir) window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const volver = () => {
    // La app de Android siempre abre por Inicio: detrás hay una pantalla nuestra a la que volver.
    if (enLaAppDeAndroid() && window.history.length > 1) router.back();
    else router.push("/");
  };

  useRemoteInput();
  useSpatialNav({
    rootRef: raiz,
    onBack: onBack ?? volver,
  });

  return (
    <div ref={raiz} className="contents">
      {children}
    </div>
  );
}
