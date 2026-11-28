import { EsqueletoRieles } from "./esqueleto-rieles";

/**
 * Silueta de Cine y series, para `loading.tsx` y el `<Suspense>` de la página.
 * Mismas medidas y márgenes que lo de verdad, para que no salte al llegar.
 */
export function EsqueletoCatalogo() {
  return (
    <div aria-hidden="true">
      {/* El héroe, que es lo que ocupa la pantalla al entrar. */}
      <div className="catalogo-esqueleto-hero is-loading" />

      <div className="catalogo-esqueleto">
        <span className="catalogo-esqueleto-titulo" />
        <div className="catalogo-esqueleto-controles">
          <span className="catalogo-esqueleto-campo" />
          {[84, 112, 92, 120].map((ancho, i) => (
            <span key={i} className="catalogo-esqueleto-pildora" style={{ width: ancho }} />
          ))}
        </div>
      </div>

      <EsqueletoRieles claseTarjeta="esqueleto-cartel" />
    </div>
  );
}
