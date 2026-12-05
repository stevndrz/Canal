/** Marcar por número: se salta al vencer el tiempo o cuando ningún número más largo empieza así. */

/** Tope de dígitos. Los números de esta app llegan a cuatro cifras. */
export const MAX_DIGITOS = 4;

/** Con 2 s el mando parecía no responder; por debajo de 1,2 s no da tiempo a buscar la tecla. */
export const ESPERA_MS = 1_500;

/** Un conteo y no un conjunto: la pregunta es si hay algo MÁS LARGO que empiece así. */
export interface IndiceMarcado<T> {
  exactos: Map<string, T>;
  cuantosEmpiezanPor: Map<string, number>;
}

export function indexarParaMarcado<T extends { number: string }>(
  canales: readonly T[],
): IndiceMarcado<T> {
  const exactos = new Map<string, T>();
  const cuantosEmpiezanPor = new Map<string, number>();

  for (const canal of canales) {
    const numero = canal.number;
    if (!numero) continue;
    // El primero gana: si dos canales comparten número, marcarlo lleva al que
    // sale antes en la lista, que es el que se está viendo en pantalla.
    if (!exactos.has(numero)) exactos.set(numero, canal);
    for (let i = 1; i <= numero.length; i++) {
      const prefijo = numero.slice(0, i);
      cuantosEmpiezanPor.set(prefijo, (cuantosEmpiezanPor.get(prefijo) ?? 0) + 1);
    }
  }

  return { exactos, cuantosEmpiezanPor };
}

/** Qué hacer después de añadir un dígito. */
export type Decision =
  /** Puede crecer: se espera a otro dígito o a que venza el tiempo. */
  | { tipo: "seguir" }
  /** No hay duda posible: se salta ya. */
  | { tipo: "saltar" }
  /** Ningún canal empieza así: no hay nada que esperar. */
  | { tipo: "no-existe" };

export function decidir<T>(indice: IndiceMarcado<T>, marcado: string): Decision {
  const cuantos = indice.cuantosEmpiezanPor.get(marcado) ?? 0;
  if (cuantos === 0) return { tipo: "no-existe" };

  const esCanal = indice.exactos.has(marcado);
  /** Si el marcado es un número completo, el índice lo cuenta a él también: se descuenta. */
  const masLargos = cuantos - (esCanal ? 1 : 0);

  if (esCanal && masLargos === 0) return { tipo: "saltar" };
  return { tipo: "seguir" };
}

/** El canal marcado, o nada si ese número no existe. */
export function canalDeMarcado<T>(indice: IndiceMarcado<T>, marcado: string): T | null {
  return indice.exactos.get(marcado) ?? null;
}

/** Pasado el tope se ignora: reiniciar con ese dígito llevaría a un canal cualquiera. */
export function siguienteMarcado(actual: string, digito: string): string | null {
  if (!/^[0-9]$/.test(digito)) return null;
  if (actual.length >= MAX_DIGITOS) return null;
  // Un cero a la izquierda no empieza ningún número de canal.
  if (actual === "" && digito === "0") return null;
  return actual + digito;
}
