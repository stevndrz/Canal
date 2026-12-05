/**
 * Lo que se ve mientras la portada se arma: sin esto, en la tele había un segundo
 * en negro y la gente volvía a pulsar OK.
 */
import { EsqueletoSuperior } from "@/components/esqueleto-superior";
import { EsqueletoPortada } from "@/components/esqueleto-portada";

export default function Cargando() {
  return (
    <div className="app-shell" aria-busy="true" aria-label="Cargando CanalCasa">
      <EsqueletoSuperior />
      <EsqueletoPortada />
    </div>
  );
}
