import type { Channel } from "@/lib/types";
import { nombreDePais, paisDe, regionDe, NOMBRE_DE_REGION } from "@/lib/origenes";

/** Qué contar de un canal sin guía, derivado en el cliente: ni peticiones ni bytes en `Channel`. */

/** Una frase por tema (`category` ya llega con el tema). */
const QUE_ES: Record<string, string> = {
  Generalista: "Programación de todo un poco: informativos, novelas, deportes y entretenimiento.",
  Noticias: "Informativos y actualidad durante todo el día.",
  Deportes: "Competiciones en directo, resúmenes y programas de análisis.",
  Infantil: "Dibujos animados y programación para niñas y niños.",
  "Películas y series": "Cine y series emitidas en continuo, sin catálogo a la carta.",
  Variedades: "Concursos, magacines, cocina, viajes y programas de entretenimiento.",
  Documentales: "Naturaleza, historia, ciencia y reportajes de larga duración.",
  Música: "Vídeos musicales y conciertos.",
  Religión: "Programación de contenido religioso.",
  Institucional: "Canal público o legislativo: sesiones, avisos oficiales y cultura.",
  Compras: "Televenta: productos y ofertas en directo.",
  Otros: "Programación variada, sin una temática fija.",
};

/** Lo de casa se cuenta como de casa. */
const QUE_ES_DE_GUATEMALA: Record<string, string> = {
  Generalista: "Señal nacional guatemalteca: noticias, revistas y producción local.",
  Noticias: "Informativos de Guatemala y de la región, durante todo el día.",
};

export interface DatosCanal {
  /** Una frase sobre qué se ve en este canal. */
  descripcion: string;
  /** Pares dato/valor para la ficha, ya filtrados: nunca vacíos. */
  datos: { termino: string; valor: string }[];
}

export function describirCanal(canal: Channel): DatosCanal {
  const pais = paisDe(canal);
  const datos: { termino: string; valor: string }[] = [];

  // Solo lo que añade algo: fuera «Formato: HLS» (casi todos) y la calidad adivinada por el nombre.
  const region = regionDe(canal);
  if (pais && region !== "guatemala" && region !== "mundo" && NOMBRE_DE_REGION[region] !== nombreDePais(pais)) {
    datos.push({ termino: "Región", valor: NOMBRE_DE_REGION[region] });
  }
  if (canal.streamUrlBackup) {
    datos.push({ termino: "Señal", valor: "Con una segunda fuente si la primera falla" });
  }

  return {
    descripcion:
      (pais === "gt" ? QUE_ES_DE_GUATEMALA[canal.category] : undefined) ??
      QUE_ES[canal.category] ??
      QUE_ES.Otros,
    datos,
  };
}
