import "server-only";

import type { ServidorStream } from "@/lib/resolvers/types";

/**
 * ¿Tiene el servidor el título? Solo Vimeus (404) y Vidlink (500) lo dicen con su estado
 * (medido con curl); los demás se dan por buenos. Nunca se esconde uno por suposición.
 */

/** Cuánto se espera a un proveedor antes de darlo por bueno y seguir. */
const ESPERA_MS = 2_500;

/** Cuánto vale una respuesta antes de volver a preguntar. */
const VIGENCIA_MS = 60 * 60 * 1000;

/** Tope de entradas recordadas, para que la memoria no crezca sin fin. */
const MAX_ENTRADAS = 2_000;

/** Se tira una cuarta parte, no todo: vaciar entera dejaba que ids inventados borraran lo útil. */
const A_TIRAR = Math.floor(MAX_ENTRADAS / 4);

interface Recuerdo {
  tiene: boolean;
  caduca: number;
  /** Última consulta, no guardado: distingue lo viejo de lo que nadie usa. */
  visto: number;
}

const memoria = new Map<string, Recuerdo>();

/** Primero lo caducado, que es gratis; si aún no cabe, lo menos consultado. */
function hacerSitio(ahora: number): void {
  if (memoria.size < MAX_ENTRADAS) return;

  for (const [clave, recuerdo] of memoria) {
    if (recuerdo.caduca <= ahora) memoria.delete(clave);
  }
  if (memoria.size < MAX_ENTRADAS) return;

  const porAntiguedad = [...memoria.entries()].sort((a, b) => a[1].visto - b[1].visto);
  for (const [clave] of porAntiguedad.slice(0, A_TIRAR)) memoria.delete(clave);
}

/** Si la pregunta falla, el servidor se conserva: uno de menos por un error de red sería peor. */
export async function servidoresConElTitulo(
  candidatos: ServidorStream[],
): Promise<ServidorStream[]> {
  const veredictos = await Promise.all(
    candidatos.map(async (servidor) => {
      if (!servidor.compruebaPorEstado) return true;
      return tieneElTitulo(servidor.id, servidor.url);
    }),
  );
  return candidatos.filter((_, i) => veredictos[i]);
}

async function tieneElTitulo(id: string, url: string): Promise<boolean> {
  const clave = `${id}|${url}`;
  const ahora = Date.now();

  const guardado = memoria.get(clave);
  if (guardado && guardado.caduca > ahora) {
    // Consultarla la mantiene viva de cara al desalojo. Ver `hacerSitio`.
    guardado.visto = ahora;
    return guardado.tiene;
  }

  let tiene = true;
  try {
    // `GET` y no `HEAD`: varios de estos servidores responden 405 o 200 a un
    // HEAD sin llegar a resolver el título, así que el estado no diría nada.
    const respuesta = await fetch(url, {
      signal: AbortSignal.timeout(ESPERA_MS),
      cache: "no-store",
      redirect: "follow",
    });
    // Solo 404 y 500 están comprobados; un 403 de Cloudflare habla de nosotros, no del título.
    if (respuesta.status === 404 || respuesta.status === 500) tiene = false;
    // El cuerpo no se lee: solo interesa el estado, y descargarlo sería tirar
    // ancho de banda del servidor en cada ficha que alguien abra.
    await respuesta.body?.cancel();
  } catch {
    // Tiempo agotado, DNS caído, bloqueo por IP: no es una respuesta sobre el
    // título, así que no se descarta nada.
    tiene = true;
  }

  hacerSitio(ahora);
  memoria.set(clave, { tiene, caduca: ahora + VIGENCIA_MS, visto: ahora });
  return tiene;
}

/** Solo para las pruebas: olvida lo aprendido. */
export function olvidarDisponibilidad(): void {
  memoria.clear();
}

/** Solo para las pruebas: cuántas respuestas se recuerdan ahora mismo. */
export function cuantasRecordadas(): number {
  return memoria.size;
}

export const TOPES = { MAX_ENTRADAS, A_TIRAR, VIGENCIA_MS } as const;
