/** Contrato de `/api/stream` para servidor y navegador: nada que lea `process.env`. */

/** `embed`: reproductor ajeno en iframe. `video`: enlace directo en `<video>` propio. */
export interface ServidorStream {
  id: string;
  /** Lo que se lee en el botón ("Servidor 1", "Servidor 2"). */
  label: string;
  url: string;
  /** Lo que va al `src` del iframe; hoy igual a `url`. La comprobación 404/500 va contra `url`. */
  urlEmbed?: string;
  tipo?: "embed" | "video";
  /** En una tele puede no pasar nunca y no se detecta desde fuera: la ficha ofrece antes la salida. */
  puertaAntirrobot?: boolean;
  /** Trae subtítulos en español. Se enseña en el botón: es lo que se busca. */
  subtitulos?: boolean;
  /** Doblaje latino (Vimeus). También se enseña en el botón. */
  latino?: boolean;
  /** Dice con su estado HTTP si no tiene el título. Ver `lib/catalog/disponibilidad.ts`. */
  compruebaPorEstado?: boolean;
}

/** La respuesta entera de `/api/stream`. */
export interface RespuestaStream {
  servidores: ServidorStream[];
}
