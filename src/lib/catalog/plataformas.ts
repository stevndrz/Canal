/** Plataformas de «Explorar por plataforma» y logo del héroe, en lógica pura. */

/** Lista cerrada: TMDB devuelve más de cien y no se recorren con mando. Max tiene dos ids. */
export const PLATAFORMAS: readonly { id: number; nombre: string }[] = [
  { id: 8, nombre: "Netflix" },
  { id: 119, nombre: "Prime Video" },
  { id: 337, nombre: "Disney+" },
  { id: 1899, nombre: "Max" },
  { id: 384, nombre: "Max" },
  { id: 350, nombre: "Apple TV+" },
  { id: 531, nombre: "Paramount+" },
  { id: 283, nombre: "Crunchyroll" },
  { id: 457, nombre: "ViX" },
];

/** La región para TMDB: los catálogos cambian por país. */
export const REGION_PLATAFORMAS = "GT";

export interface Plataforma {
  id: number;
  nombre: string;
  /** Ruta del logo en TMDB (`/abc.jpg`), sin tamaño. */
  logo: string;
}

/** Lo que devuelve TMDB por cada proveedor. */
export interface ProveedorTmdb {
  provider_id: number;
  provider_name?: string;
  logo_path?: string | null;
}

/** Solo las conocidas, en el orden de la lista y sin repetir nombre (si llegan los dos Max, gana el primero). */
export function plataformasDeLaRegion(proveedores: readonly ProveedorTmdb[]): Plataforma[] {
  const porId = new Map(proveedores.map((p) => [p.provider_id, p]));
  const vistas = new Set<string>();
  const resultado: Plataforma[] = [];
  for (const { id, nombre } of PLATAFORMAS) {
    const proveedor = porId.get(id);
    if (!proveedor?.logo_path || vistas.has(nombre)) continue;
    vistas.add(nombre);
    resultado.push({ id, nombre, logo: proveedor.logo_path });
  }
  return resultado;
}

/** El id de `?plataforma=` si es uno de los que se ofrecen; si no, `null`. */
export function plataformaValida(valor: string | undefined | null): number | null {
  const id = Number(valor);
  return Number.isInteger(id) && PLATAFORMAS.some((p) => p.id === id) ? id : null;
}

/** Solo suscripción o gratis: «qué puedo ver con lo que ya pago». */
export function consultaDePlataforma(id: number | null): string {
  if (id === null) return "";
  return `&with_watch_providers=${id}&watch_region=${REGION_PLATAFORMAS}&with_watch_monetization_types=flatrate|free|ads`;
}

/** Un logo de título tal como viene de `/images`. */
export interface LogoTmdb {
  file_path: string;
  iso_639_1?: string | null;
  vote_average?: number;
}

/** En español o sin idioma, nunca en otro: un logo en inglés sobre una sinopsis en español parece error. */
export function elegirLogo(logos: readonly LogoTmdb[] | undefined): string | null {
  if (!logos?.length) return null;
  const mejor = (lista: readonly LogoTmdb[]) =>
    [...lista].sort((a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0))[0]?.file_path ?? null;
  const enEspanol = logos.filter((l) => l.iso_639_1 === "es");
  if (enEspanol.length) return mejor(enEspanol);
  const sinIdioma = logos.filter((l) => !l.iso_639_1);
  return sinIdioma.length ? mejor(sinIdioma) : null;
}
