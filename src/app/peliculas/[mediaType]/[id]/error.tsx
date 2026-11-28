"use client";

import { useEffect } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";

/**
 * Error propio de la ficha, para no caer al de la raíz, que no ofrece volver al catálogo.
 * `reset()` reintenta sin recargar la página.
 */
export default function ErrorDeFicha({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // El `digest` es lo único que ata esta pantalla con la traza del
    // servidor: sin registrarlo, un fallo en producción es irrastreable.
    console.error("La ficha no cargó:", error.digest ?? error.message);
  }, [error]);

  return (
    <main className="pantalla-mensaje">
      <div className="estado-vacio">
        <TriangleAlert aria-hidden="true" />
        <p className="estado-vacio-titulo">No pudimos abrir esta película o serie</p>
        <p className="estado-vacio-detalle">
          Puede ser un problema de conexión. Volver a intentar suele bastar.
        </p>
        <div className="estado-vacio-acciones">
          <button type="button" data-nav="button" className="primary" autoFocus onClick={reset}>
            Volver a intentar
          </button>
          <Link href="/peliculas" data-nav="button" className="secondary">
            Volver al catálogo
          </Link>
        </div>
      </div>
    </main>
  );
}
