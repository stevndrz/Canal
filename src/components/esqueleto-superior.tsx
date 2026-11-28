/**
 * Silueta de la barra: la de verdad vive en cada página y al navegar la pantalla
 * quedaba negra. Sin `[data-nav]`, para no perder el foco al sustituirse.
 */
export function EsqueletoSuperior() {
  return (
    <div className="esqueleto-barra" aria-hidden="true">
      <span className="esqueleto-marca" />
      <span className="esqueleto-destinos">
        {/* Seis, que son los destinos que hay. Anchos distintos para que no
            parezca una regla graduada. */}
        {[68, 76, 92, 78, 80, 66].map((ancho, i) => (
          <span key={i} style={{ width: ancho }} />
        ))}
      </span>
      <span className="esqueleto-reloj" />
    </div>
  );
}
