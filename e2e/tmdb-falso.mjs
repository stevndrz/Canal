/**
 * Un TMDB de mentira: lo justo para que se pinten Películas, Series y una ficha. Como el de
 * verdad, contesta un error a una página que no sea un entero del 1 al 500.
 */
const GENEROS = [
  { id: 28, name: "Acción" },
  { id: 35, name: "Comedia" },
  { id: 18, name: "Drama" },
];

function titulo(tipo, id) {
  const nombre = `${tipo === "tv" ? "Serie" : "Película"} de prueba ${id}`;
  return {
    id,
    media_type: tipo,
    [tipo === "tv" ? "name" : "title"]: nombre,
    [tipo === "tv" ? "first_air_date" : "release_date"]: "2020-01-01",
    overview: "Una sinopsis.",
    poster_path: "/cartel.jpg",
    vote_average: 7,
    genre_ids: [28],
  };
}

/** @param {URL} url */
export function tmdbFalso(url) {
  const ruta = url.pathname.replace(/^\/tmdb/, "");
  const pagina = url.searchParams.get("page") ?? "1";
  if (!/^\d+$/.test(pagina) || Number(pagina) < 1 || Number(pagina) > 500) {
    return { estado: 400, datos: { success: false, status_message: "Invalid page" } };
  }

  const ficha = /^\/(movie|tv)\/(\d+)$/.exec(ruta);
  if (ficha) {
    const [, tipo, id] = ficha;
    const seasons = tipo === "tv" ? [{ season_number: 1, episode_count: 3 }] : [];
    return { estado: 200, datos: { ...titulo(tipo, Number(id)), runtime: 100, genres: [GENEROS[0]], seasons } };
  }
  if (/^\/tv\/\d+\/season\/\d+$/.test(ruta)) {
    return { estado: 200, datos: { episodes: [1, 2, 3].map((n) => ({ episode_number: n, name: `Capítulo ${n}` })) } };
  }
  if (ruta.startsWith("/genre/")) return { estado: 200, datos: { genres: GENEROS } };

  const lista = /^\/(?:discover|trending)\/(movie|tv)/.exec(ruta);
  const primero = Number(pagina) * 100;
  const results = lista ? Array.from({ length: 20 }, (_, i) => titulo(lista[1], primero + i)) : [];
  return { estado: 200, datos: { page: Number(pagina), total_pages: lista ? 30 : 1, results } };
}
