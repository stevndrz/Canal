import { TopNav } from "@/components/shell/top-nav";
import { NavegacionCatalogo } from "./navegacion-catalogo";

/**
 * Silueta de la ficha mientras llega: antes era medio segundo de negro sin barra ni Atrás.
 * La usan `loading.tsx` y el `<Suspense>` de la página, para no cambiar dos veces.
 */
export function EsqueletoFicha() {
  return (
    <NavegacionCatalogo subirAlAbrir>
      <div className="app-shell" aria-busy="true" aria-label="Abriendo la ficha">
        <TopNav />
        <div className="esqueleto-ficha" aria-hidden="true">
          <div className="esqueleto-ficha-portada">
            <span className="esqueleto-ficha-cartel" />
            <span className="esqueleto-ficha-lineas">
              <span className="esqueleto-ficha-linea is-titulo" />
              <span className="esqueleto-ficha-linea is-media" />
              <span className="esqueleto-ficha-linea is-corta" />
            </span>
          </div>
          <div className="esqueleto-ficha-acciones">
            <span className="is-boton" />
            <span />
            <span />
          </div>
          <div className="esqueleto-ficha-video is-loading" />
        </div>
      </div>
    </NavegacionCatalogo>
  );
}
