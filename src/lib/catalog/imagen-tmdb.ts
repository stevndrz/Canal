/**
 * Tamaño de imagen de TMDB según la pantalla con `srcset`/`sizes`, sin optimizador.
 * Las carátulas ya iban bien; el derroche era el fondo: `w1280` en un teléfono.
 */

const TAMANO = /\/t\/p\/[a-z0-9]+\//;

/** La misma imagen de TMDB en otro tamaño. Si no es de TMDB, tal cual. */
export function enTamano(url: string, tamano: string): string {
  return url.replace(TAMANO, `/t/p/${tamano}/`);
}

export function esDeTmdb(url: string): boolean {
  return url.includes("image.tmdb.org") && TAMANO.test(url);
}

/** `sizes` de 260 px en el teléfono a propósito: a 3× sale `w780`; con el ancho real elegiría `w1280`. */
export function fondoResponsivo(url: string): { src: string; srcSet?: string; sizes?: string } {
  if (!esDeTmdb(url)) return { src: url };
  const grande = enTamano(url, "w1280");
  return {
    src: grande,
    srcSet: `${enTamano(url, "w780")} 780w, ${grande} 1280w`,
    sizes: "(max-width: 700px) 260px, 100vw",
  };
}
