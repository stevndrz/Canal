/**
 * Dos rieles de relleno plano, sin brillo: animar catorce tarjetas a la vez lastra
 * una tele vieja justo mientras arma la pantalla.
 */
export function EsqueletoRieles({ claseTarjeta }: { claseTarjeta: string }) {
  return (
    <>
      {[0, 1].map((riel) => (
        <div className="esqueleto-riel" key={riel}>
          <div className="esqueleto-titulo" />
          <div className="esqueleto-fila">
            {[0, 1, 2, 3, 4, 5].map((tarjeta) => (
              <div className={claseTarjeta} key={tarjeta} />
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
