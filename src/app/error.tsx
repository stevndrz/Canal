"use client";

import { useEffect, useState } from "react";
import { House, RotateCw, TriangleAlert } from "lucide-react";
import { Boton, PantallaMensaje } from "@/components/ui";
import { hayRed } from "@/lib/hay-red";

/**
 * Frontera de error: sin ella, un fallo deja la pantalla en blanco.
 * `retry()` evita el arranque en frío; «Ir al inicio» recarga por si falla la portada.
 */
export default function ErrorDeAplicacion({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    // El `digest` es lo único que permite atar esta pantalla con la traza del
    // servidor: sin registrarlo, un fallo en producción es irrastreable.
    console.error("CanalCasa se cayó:", error.digest ?? error.message);
  }, [error]);

  /** Sin red, `retry()` y recargar acaban en la página de error del navegador: se avisa y se espera aquí. */
  const [sinRed, setSinRed] = useState(false);
  const siHayRed = async (seguir: () => void) => {
    if (await hayRed()) seguir();
    else setSinRed(true);
  };

  /**
   * Una pantalla que no se descargó (un microcorte, o una versión nueva que ya no tiene ese archivo)
   * queda fallida para React: con `retry()` se volvía aquí cada vez que se abría.
   */
  const reintentar = () =>
    siHayRed(() => (error.name === "ChunkLoadError" ? window.location.reload() : retry()));

  // Recarga de verdad, a propósito (ver arriba): si la portada es lo que
  // falla, una navegación del enrutador se quedaría en este mismo error.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  const irAlInicio = () => siHayRed(() => window.location.assign("/"));

  return (
    <PantallaMensaje
      icono={<TriangleAlert />}
      titulo={sinRed ? "No hay internet" : "Algo se rompió"}
      texto={
        sinRed
          ? "En cuanto vuelva la conexión, pulsa Reintentar."
          : "No pudimos cargar esta pantalla. Suele ser un corte momentáneo: volver a intentarlo casi siempre basta."
      }
      alAtras={irAlInicio}
      acciones={
        <>
          <Boton variante="primario" tamano="lg" icono={<RotateCw />} onClick={reintentar}>
            Reintentar
          </Boton>
          <Boton variante="secundario" tamano="lg" icono={<House />} onClick={irAlInicio}>
            Ir al inicio
          </Boton>
        </>
      }
    />
  );
}
