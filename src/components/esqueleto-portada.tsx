import { EsqueletoRieles } from "./esqueleto-rieles";

/**
 * Silueta de la portada: dibuja dónde caerá cada cosa para que no salte.
 * Sin ningún `[data-nav]`: el foco se perdería al sustituirse.
 */
export function EsqueletoPortada() {
  return (
    <section className="content">
      <div className="live-slot">
        <div className="esqueleto-directo is-loading" />
      </div>

      <EsqueletoRieles claseTarjeta="esqueleto-tarjeta" />
    </section>
  );
}
