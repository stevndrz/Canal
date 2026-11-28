"use client";

import { useEffect, useState } from "react";
import type { CardItem } from "@/lib/media-item";
import type { MediaType } from "@/lib/catalog/types";
import { leerRespuestaBusqueda, type EstadoBusqueda } from "@/lib/catalog/busqueda";

/** Una ficha de resultado, con lo que hace falta para abrirla. */
export interface TituloEncontrado extends CardItem {
  mediaType: MediaType;
  id: string;
}

/**
 * Títulos que coinciden con lo escrito, con antirrebote (250 ms) y cancelación:
 * sin ella, una respuesta lenta de «bat» pisaría la de «batman».
 */
export function useBuscarTitulos(consulta: string) {
  const [respuesta, setRespuesta] = useState<{
    para: string;
    fichas: TituloEncontrado[];
    estado: EstadoBusqueda;
  }>({ para: "", fichas: [], estado: "ok" });
  const [cargando, setCargando] = useState(false);

  const limpia = consulta.trim();
  const buscable = limpia.length >= 2;

  useEffect(() => {
    if (!buscable) return;

    const control = new AbortController();

    // «Buscando…» cuando sale la petición, no al pulsar: durante el antirrebote no hay nada en marcha.
    const temporizador = setTimeout(() => {
      setCargando(true);
      fetch(`/api/buscar?q=${encodeURIComponent(limpia)}`, { signal: control.signal })
        .then(async (http) => {
          // El cuerpo se lee aunque el estado no sea 2xx: un 503 trae
          // `disponible: false` y un 429 su propio aviso. Ver `busqueda.ts`.
          const cuerpo: unknown = await http.json().catch(() => null);
          const leida = leerRespuestaBusqueda<TituloEncontrado>(http.status, cuerpo);
          setRespuesta({ para: limpia, fichas: leida.resultados, estado: leida.estado });
          setCargando(false);
        })
        .catch(() => {
          // `AbortError` es una tecla más. Si fue la red, se anota para que el esqueleto no quede para siempre.
          if (control.signal.aborted) return;
          setRespuesta({ para: limpia, fichas: [], estado: "no-disponible" });
          setCargando(false);
        });
    }, 250);

    return () => {
      clearTimeout(temporizador);
      control.abort();
    };
  }, [limpia, buscable]);

  /**
   * Derivado en el render: los resultados viejos desaparecen al teclear. `pendiente` cubre
   * antirrebote y red, y evita el parpadeo de «Sin resultados» entre teclas.
   */
  const alDia = buscable && respuesta.para === limpia;
  const resultados = alDia ? respuesta.fichas : [];
  const pendiente = buscable && !alDia;

  return {
    resultados,
    cargando: buscable && cargando,
    pendiente,
    /** Hay al menos dos letras: con menos no se pregunta a nadie. */
    buscable,
    /** Cómo fue la última respuesta para lo que hay escrito. */
    estado: alDia ? respuesta.estado : ("ok" as EstadoBusqueda),
  };
}
