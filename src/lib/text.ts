/** Normalizaciones de texto compartidas por el parser M3U, el EPG y los logos. */

/** Fuera de las funciones: sin `\p{…}` nativo (Chromium < 64) se compila a una regex gigante que colgaba la tele. */
const DIACRITICOS = /\p{Diacritic}/gu;
const SUFIJOS_DE_CALIDAD = /\b(hd|fhd|uhd|4k|sd)\b/g;
const LETRA_O_NUMERO = /[\p{L}\p{N}]/u;
const SOLO_ASCII = /^[\x00-\x7f]*$/;
/** Los únicos diacríticos de Unicode que caen dentro de ASCII. */
const DIACRITICOS_ASCII = /[\^`]/g;

/** Camino rápido para ASCII (casi toda la lista): la clase compilada costaba medio segundo en una tele. Igual resultado. */
export function normalizeText(value: string): string {
  if (SOLO_ASCII.test(value)) return value.replace(DIACRITICOS_ASCII, "").toLowerCase();
  return value.normalize("NFD").replace(DIACRITICOS, "").toLowerCase();
}

/** ¿Letra o número de cualquier alfabeto? Con atajo para ASCII, por lo mismo. */
function esLetraONumero(caracter: string): boolean {
  const codigo = caracter.charCodeAt(0);
  if (codigo < 128) {
    return (codigo >= 48 && codigo <= 57) || (codigo >= 65 && codigo <= 90) || (codigo >= 97 && codigo <= 122);
  }
  return LETRA_O_NUMERO.test(caracter);
}

/** Clave para emparejar canales entre lista, guía y logos. `logo-index.json` se hizo con ella: si cambia, dejan de casar. */
export function normalizeChannelName(value: string): string {
  const cleaned = normalizeText(value).replace(SUFIJOS_DE_CALIDAD, " ");
  let resultado = "";
  for (const caracter of Array.from(cleaned)) {
    if (esLetraONumero(caracter)) resultado += caracter;
  }
  return resultado;
}

/** Formas progresivamente más simples del nombre, de la más específica a la más general. */
export function channelNameVariants(name: string): string[] {
  const variants = [name];
  const withoutParens = name.replace(/\s*\([^)]*\)\s*$/, "").trim();
  if (withoutParens && withoutParens !== name) variants.push(withoutParens);
  return variants;
}
