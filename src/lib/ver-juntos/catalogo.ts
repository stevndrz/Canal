import type { SubtitleTrack } from "@/lib/catalog/types";

/**
 * «Nuestras películas» de R2 (`peliculas/catalogo.json`, lo escribe `subir-pelicula.ps1`).
 * Viene de fuera: lo que no tenga forma se descarta, y solo pasan URLs http(s).
 */

export interface PeliculaNuestra {
  id: string;
  titulo: string;
  /** El `master.m3u8`. */
  url: string;
  subtitulos: SubtitleTrack[];
  /** En segundos, si se sabe. */
  duracion?: number;
  /** Cuándo se subió (ms), si el catálogo lo dice: para la etiqueta «Nueva». */
  subida?: number;
}

export function rutaCatalogo(base: string): string {
  return `${base}/peliculas/catalogo.json`;
}

const esHttp = (valor: unknown): valor is string => typeof valor === "string" && /^https?:\/\//i.test(valor);
const texto = (valor: unknown, tope: number): string => (typeof valor === "string" ? valor.trim().slice(0, tope) : "");

/** `ConvertTo-Json` de PowerShell 5.1 escribe a veces una lista de uno sin corchetes. */
function comoLista(crudo: unknown): unknown[] {
  if (Array.isArray(crudo)) return crudo;
  return crudo && typeof crudo === "object" ? [crudo] : [];
}

export function leerSubtitulos(crudo: unknown): SubtitleTrack[] {
  const pistas: SubtitleTrack[] = [];
  for (const s of comoLista(crudo).slice(0, 20)) {
    if (!s || typeof s !== "object") continue;
    const pista = s as Record<string, unknown>;
    // Que sea un .vtt: una subida dejó una pista que apuntaba a la carpeta y salía como «Subtítulos».
    if (!esHttp(pista.url) || !/\.vtt(?:[?#]|$)/i.test(pista.url)) continue;
    pistas.push({
      url: pista.url,
      label: texto(pista.label, 60) || "Subtítulos",
      srclang: texto(pista.srclang, 12) || "und",
    });
  }
  return pistas;
}

export function leerCatalogo(crudo: unknown): PeliculaNuestra[] {
  if (!crudo || typeof crudo !== "object") return [];
  const lista = comoLista((crudo as { peliculas?: unknown }).peliculas);

  const peliculas: PeliculaNuestra[] = [];
  const vistos = new Set<string>();
  for (const p of lista.slice(0, 200)) {
    if (!p || typeof p !== "object") continue;
    const entrada = p as Record<string, unknown>;
    const id = texto(entrada.id, 120);
    if (!id || vistos.has(id) || !esHttp(entrada.url)) continue;
    vistos.add(id);
    const duracion = typeof entrada.duracion === "number" && entrada.duracion > 0 ? entrada.duracion : undefined;
    const subida = typeof entrada.subida === "string" ? Date.parse(entrada.subida) : NaN;
    peliculas.push({
      id,
      titulo: texto(entrada.titulo, 200) || id,
      url: entrada.url,
      subtitulos: leerSubtitulos(entrada.subtitulos),
      duracion,
      ...(Number.isFinite(subida) ? { subida } : {}),
    });
  }
  return peliculas;
}
