import "server-only";

/**
 * Lo que no puede llegar al navegador; `server-only` hace de la fuga un error de compilación.
 * Sin credenciales escritas a fuego: ver `docs/SEGURIDAD.md`.
 */

/** Sin el hash de revisión en la ruta: con él, lo editado en el gist no llegaba nunca. */
const M3U_POR_DEFECTO =
  "https://gist.githubusercontent.com/stevndrz/8249817782d5a3c659f963f565916243/raw/gistfile1.txt";

const TMDB_POR_DEFECTO = "https://api.themoviedb.org/3";

/** Función y no objeto: evaluado al importar congelaría el `process.env` vacío del navegador. */
export function serverConfig() {
  return {
    /** Lista de canales. La lee `m3u.ts`. */
    m3uUrl: process.env.M3U_URL || M3U_POR_DEFECTO,

    /** Interruptor de emergencia: manda los 7.822 canales en el HTML, como antes. */
    canalesEnHtml: process.env.CANALES_EN_HTML?.trim() === "todos",

    /** Guía XMLTV. Sin ella las filas no dicen qué están dando. */
    epgUrl: process.env.EPG_URL || "",

    /** Credencial de TMDB. La lee `catalog/tmdb.ts`. */
    tmdbCredencial: process.env.TMDB_API_KEY?.trim() || "",

    /** Secreto de Pusher: solo firma las salas de Ver juntos. Ver `/api/pusher/auth`. */
    pusherSecreto: process.env.PUSHER_SECRET?.trim() || "",

    /** API key de Vimeus para sus listados; secreta. Sin ella Vimeus funciona igual, sin los extras. */
    vimeusApiKey: process.env.VIMEUS_API_KEY?.trim() || "",

    /** Addons de Stremio con enlaces directos, separados por comas. */
    stremioManifestos: process.env.STREMIO_MANIFESTS?.trim() || "",

    /** Aquí y no en `tmdb.ts`: la credencial va a donde diga esto, así que se lee junto a las credenciales. */
    tmdbApiBase: baseDeTmdb(),
  };
}

/** La forma, no el esquema: un simulador local vive en `http://`. Sin barra final, o saldría `//movie/1`. */
function baseDeTmdb(): string {
  const crudo = process.env.TMDB_API_BASE?.trim();
  if (!crudo) return TMDB_POR_DEFECTO;

  try {
    new URL(crudo);
  } catch {
    console.error(`❌ TMDB_API_BASE no es una URL válida; se usa la API pública — ${crudo}`);
    return TMDB_POR_DEFECTO;
  }

  return crudo.replace(/\/+$/, "");
}
