/**
 * De qué va un canal. El país vive en `origenes.ts`: mezclarlo llenaba «Internacional» con media
 * lista. Manda el `group-title` (tres de cada cuatro lo traen); el nombre es el respaldo.
 */

import { normalizeText } from "./text";

/** Orden dentro de cada sección: los generalistas primero, que se buscan por nombre. */
export const TEMAS = [
  "Generalista",
  "Noticias",
  "Deportes",
  "Infantil",
  "Películas y series",
  "Variedades",
  "Documentales",
  "Música",
  "Religión",
  "Institucional",
  "Compras",
  "Otros",
] as const;

export type Tema = (typeof TEMAS)[number];

/**
 * `group-title` normalizado → tema, en inglés y en español. Lo que no es un tema
 * («Guatemala», «Latino») no está: cae al nombre y el país lo resuelve `origenes.ts`.
 */
const TEMA_DE_GRUPO: Record<string, Tema> = {
  general: "Generalista",
  generalista: "Generalista",
  news: "Noticias",
  weather: "Noticias",
  noticias: "Noticias",
  informativos: "Noticias",
  sports: "Deportes",
  sport: "Deportes",
  deportes: "Deportes",
  kids: "Infantil",
  animation: "Infantil",
  infantil: "Infantil",
  ninos: "Infantil",
  movies: "Películas y series",
  movie: "Películas y series",
  series: "Películas y series",
  classic: "Películas y series",
  cine: "Películas y series",
  peliculas: "Películas y series",
  "peliculas y series": "Películas y series",
  documentary: "Documentales",
  education: "Documentales",
  science: "Documentales",
  culture: "Documentales",
  documentales: "Documentales",
  cultura: "Documentales",
  educacion: "Documentales",
  music: "Música",
  musica: "Música",
  religious: "Religión",
  religion: "Religión",
  religioso: "Religión",
  entertainment: "Variedades",
  comedy: "Variedades",
  lifestyle: "Variedades",
  travel: "Variedades",
  cooking: "Variedades",
  auto: "Variedades",
  outdoor: "Variedades",
  family: "Variedades",
  relax: "Variedades",
  business: "Variedades",
  entretenimiento: "Variedades",
  variedades: "Variedades",
  legislative: "Institucional",
  public: "Institucional",
  institucional: "Institucional",
  shop: "Compras",
  compras: "Compras",
};

/** Con varios, este orden: «General;News» es un generalista, no un canal de noticias. */
const PRIORIDAD_ENTRE_TEMAS: readonly Tema[] = [
  "Generalista",
  "Noticias",
  "Deportes",
  "Infantil",
  "Películas y series",
  "Documentales",
  "Música",
  "Religión",
  "Variedades",
  "Institucional",
  "Compras",
];

/** `null` si no declara ninguno que entendamos («Undefined», vacío…). */
export function temaDeGrupo(grupo: string): Tema | null {
  const encontrados = grupo
    .split(/[;,|/]/)
    .map((trozo) => TEMA_DE_GRUPO[normalizeText(trozo).trim()])
    .filter((tema): tema is Tema => Boolean(tema));
  if (encontrados.length === 0) return null;
  for (const tema of PRIORIDAD_ENTRE_TEMAS) {
    if (encontrados.includes(tema)) return tema;
  }
  return encontrados[0];
}

/** Las reglas de `categories.ts` sin `bbc|public|legislative` (metía «BBC Comedy») ni las de idioma. */
const REGLAS_POR_NOMBRE: { tema: Tema; patron: RegExp }[] = [
  { tema: "Deportes", patron: /\b(sport|sports|deporte|deportes|futbol|football|soccer|nba|nfl|mlb|tennis|ufc|espn|fox sports|tudn)\b/ },
  { tema: "Noticias", patron: /\b(news|noticias|noticiero|cnn|dw|teleprensa|telediario)\b/ },
  { tema: "Películas y series", patron: /\b(movie|movies|cine|pelicula|peliculas|series|film|films|classic|cinemax|hbo|cinecanal)\b/ },
  { tema: "Documentales", patron: /\b(documentary|documental|documentales|culture|cultura|science|ciencia|education|educativo|history|historia)\b/ },
  { tema: "Infantil", patron: /\b(kids|kid|infantil|ninos|cartoon|cartoons|disney|nick|boomerang|animation|animacion)\b/ },
  { tema: "Música", patron: /\b(music|musica|radio|mtv)\b/ },
  { tema: "Religión", patron: /\b(religion|religious|religioso|iglesia|dios|peniel|bethel|rhema|cristo|biblia)\b/ },
  { tema: "Variedades", patron: /\b(entertainment|entretenimiento|variedades|lifestyle|travel|viajes|outdoor|auto|business|comedy|comedia)\b/ },
];

export function temaPorNombre(nombre: string): Tema {
  const normalizado = normalizeText(nombre);
  for (const { tema, patron } of REGLAS_POR_NOMBRE) {
    if (patron.test(normalizado)) return tema;
  }
  return "Otros";
}

/** El tema de un canal: lo que diga la lista y, si no dice nada, su nombre. */
export function temaDeCanal({ nombre, grupo = "" }: { nombre: string; grupo?: string }): Tema {
  return temaDeGrupo(grupo) ?? temaPorNombre(nombre);
}

/** ¿Es una de las doce? Lo que llega por la red se comprueba antes de usarlo. */
export function esTema(valor: string): valor is Tema {
  return (TEMAS as readonly string[]).includes(valor);
}

/** Posición del tema en `TEMAS`; lo desconocido, al final. */
export function ordenDeTema(tema: string): number {
  const indice = (TEMAS as readonly string[]).indexOf(tema);
  return indice === -1 ? TEMAS.length : indice;
}

/** Generalista sin chip (es lo de Todo); los tres últimos van tras «Más». */
export const TEMAS_CON_CHIP: readonly Tema[] = [
  "Noticias",
  "Deportes",
  "Infantil",
  "Películas y series",
  "Variedades",
  "Música",
  "Documentales",
  "Religión",
];

export const TEMAS_DE_MAS: readonly Tema[] = ["Generalista", "Institucional", "Compras", "Otros"];

/** Para URL y `data-*`: sin espacios ni tildes. */
export function claveDeTema(tema: Tema): string {
  return normalizeText(tema).replace(/\s+/g, "-");
}

export function temaDeClave(clave: string): Tema | null {
  return TEMAS.find((tema) => claveDeTema(tema) === clave) ?? null;
}
