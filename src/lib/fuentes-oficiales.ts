/**
 * Las URLs de la lista para Canal 3, 7 y TN23 dan 403 fuera de Guatemala; estas son las de
 * chapintv.com. Por `tvg-id` («Canal 3» hay en cinco países). Revisar con `scripts/revisar-fuentes.mjs`.
 */

interface FuenteOficial {
  principal: string;
  respaldo: string;
}

/** Principal: el master con *content steering*. Respaldo: la otra distribución. */
function deChapinTv(id: string): FuenteOficial {
  return {
    principal: `https://ddycmnicl95kp.cloudfront.net/live/${id}/master.m3u8`,
    respaldo: `https://d6qmllupbc5d2.cloudfront.net/hls/${id}/index.m3u8`,
  };
}

/** Clave: el `tvg-id` sin la parte de `@SD`/`@HD`, en minúsculas. */
export const FUENTES_OFICIALES: Readonly<Record<string, FuenteOficial>> = {
  "canal3.gt": deChapinTv("i8bocdjcqa5r"),
  "canal7.gt": deChapinTv("hm8maie2jnn2"),
  "tn23.gt": deChapinTv("by1ualyjwslr"),
};

export function fuenteOficial(tvgId: string): FuenteOficial | undefined {
  const clave = tvgId.split("@")[0].trim().toLowerCase();
  return clave ? FUENTES_OFICIALES[clave] : undefined;
}

/** Canal 3 y 7 emiten 16:9 apretado en 720×480 con píxel cuadrado (3:2): la gente sale delgada. */
const ANAMORFICAS = ["i8bocdjcqa5r", "hm8maie2jnn2"];

/** Cuánto hay que ensanchar 3:2 para que sea 16:9: (16/9) / (3/2) = 32/27. */
export const ENSANCHE_ANAMORFICO = 32 / 27;

/** Solo si la URL es de esas señales y la imagen mide 3:2: si pasan a 720p, deja de aplicarse sola. */
export function ensancheDeImagen(url: string, ancho?: number, alto?: number): number {
  if (!ancho || !alto || Math.abs(ancho / alto - 1.5) > 0.01) return 1;
  return ANAMORFICAS.some((id) => url.includes(`/${id}/`)) ? ENSANCHE_ANAMORFICO : 1;
}
