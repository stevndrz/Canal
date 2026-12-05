/**
 * La configuración que puede ver el navegador. `NEXT_PUBLIC_*` literales: Next los sustituye
 * por texto. Solo este archivo y `config.server.ts` leen `process.env`.
 */
export const publicConfig = {
  /** Se busca por nombre en la M3U; si no aparece, se usa el primero que haya. */
  canalInicial: process.env.NEXT_PUBLIC_CANAL_INICIAL || "Canal 7",

  /** Los de cajón en cualquier aparato sin configurarlo; por nombre, porque el id se mueve. */
  canalesDeCasa: (process.env.NEXT_PUBLIC_CANALES_CASA || "Canal 3, Canal 7, TN23, Guatevision")
    .split(",")
    .map((nombre) => nombre.trim())
    .filter(Boolean),

  /** Servidor de embeds propio, delante de la lista. Admite `{tmdbId}`, `{season}` y `{episode}`. */
  embedPropioPelicula: process.env.NEXT_PUBLIC_EMBED_PROVIDER_MOVIE?.trim() || "",
  embedPropioSerie: process.env.NEXT_PUBLIC_EMBED_PROVIDER_TV?.trim() || "",

  /** Clave y clúster de Pusher son públicos por diseño; sin clave, «Ver juntos» se esconde. */
  pusherKey: process.env.NEXT_PUBLIC_PUSHER_KEY?.trim() || "",
  pusherCluster: process.env.NEXT_PUBLIC_PUSHER_CLUSTER?.trim() || "mt1",

  /** Bucket público de R2 con `peliculas/catalogo.json`; sin él, no hay estante. */
  peliculasUrl: (process.env.NEXT_PUBLIC_PELICULAS_URL?.trim() || "").replace(/\/+$/, ""),

  /** Pública por diseño (va en cada iframe y Vimeus la valida por dominio); la API key va aparte. */
  vimeusViewKey: process.env.NEXT_PUBLIC_VIMEUS_VIEW_KEY?.trim() || "-cDmA0w7jgrm91zCZcpj_o9BzcP4hxnBqAOTh1ckDUM",

} as const;
