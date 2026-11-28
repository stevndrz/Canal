/**
 * Fallo de Safari iOS 26 (WebKit 300523): tras el teclado, `offsetTop` ≠ 0 y las barras fijas
 * se corren. Solo tras teclado y sin rebote: corregir en el rebote las dejaba flotando.
 */
export interface MedidasViewport {
  /** `visualViewport.offsetTop` */
  offsetTop: number;
  /** `visualViewport.height` */
  height: number;
  /** `visualViewport.scale` */
  scale: number;
  /** `window.innerHeight` */
  innerHeight: number;
  /** Hay un campo con foco, o lo hubo y no se ha vuelto a mover la página. */
  trasTeclado: boolean;
  /** La página está estirada más allá de su principio o de su final. */
  rebote: boolean;
}

/** ¿Está la página más allá de sus límites? (el rebote elástico de iOS). */
export function estaRebotando(scrollY: number, altoPagina: number, innerHeight: number): boolean {
  return scrollY < -1 || scrollY > Math.max(0, altoPagina - innerHeight) + 1;
}

/** Más que esto de diferencia es el teclado abierto, no un desajuste. */
const TECLADO_PX = 150;

export function desfaseDeBarras(m: MedidasViewport): { arriba: number; abajo: number } {
  // Con zoom de pellizco las barras deben quedarse donde están: es la página
  // ampliada, no un fallo.
  if (Math.abs(m.scale - 1) > 0.01) return { arriba: 0, abajo: 0 };
  // Sin teclado de por medio, o con la página rebotando, Safari ya pone las
  // barras donde tocan: moverlas es lo que las descoloca.
  if (!m.trasTeclado || m.rebote) return { arriba: 0, abajo: 0 };
  const arriba = Math.abs(m.offsetTop) < 1 ? 0 : Math.round(m.offsetTop);
  // Con el teclado abierto la barra de abajo se queda tras él, como siempre:
  // subirla encima del teclado taparía lo que se escribe.
  const tecladoAbierto = m.innerHeight - m.height > TECLADO_PX;
  const abajoBruto = m.offsetTop + m.height - m.innerHeight;
  const abajo = tecladoAbierto || Math.abs(abajoBruto) < 1 ? 0 : Math.round(abajoBruto);
  return { arriba, abajo };
}
