/**
 * Freno en memoria: las rutas llaman a TMDB con nuestra credencial. Cada instancia tiene su
 * `Map`, así que no es infalible; para algo serio, el WAF de Vercel.
 */

/** Cuántas peticiones se admiten por IP dentro de la ventana. */
const PETICIONES = 30;
/** Tamaño de la ventana. */
const VENTANA_MS = 60_000;
/** Tope del `Map`: falsificar `x-forwarded-for` lo haría crecer sin fin. Al pasarse se vacía. */
const MAX_IPS = 5_000;

/** Tope global, que no se falsifica cambiando de IP. Holgado: si se agota, deja fuera a todos. */
const TOPE_GLOBAL = PETICIONES * 20;

interface Ventana {
  contador: number;
  hasta: number;
}

const visto = new Map<string, Ventana>();

/** Una por cupo; los cupos son nombres fijos del código, así que no crece. */
const compartidas = new Map<string, Ventana>();

/** La sala tiene cupo propio: las carátulas del catálogo la dejaban en 429 (#94). */
export type Cupo = "general" | "sala";

/** De menos a más falsificable; `x-forwarded-for` como último recurso, sostenido por `TOPE_GLOBAL`. */
export function identificarCliente(request: Request): string {
  const deVercel = request.headers.get("x-vercel-forwarded-for");
  if (deVercel) return deVercel.split(",")[0]!.trim();

  const real = request.headers.get("x-real-ip");
  if (real) return real.trim();

  const reenviado = request.headers.get("x-forwarded-for");
  if (reenviado) return reenviado.split(",")[0]!.trim();

  return "desconocido";
}

/** `true` si se pasa del cupo; `ahora` inyectado para probar sin esperar. */
export function excedeLimite(clave: string, ahora: number = Date.now(), cupo: Cupo = "general"): boolean {
  if (visto.size > MAX_IPS) visto.clear();
  let compartida = compartidas.get(cupo);
  if (!compartida) {
    compartida = { contador: 0, hasta: 0 };
    compartidas.set(cupo, compartida);
  }
  // El cupo general conserva sus claves de siempre (la IP a secas).
  const claveDeCupo = cupo === "general" ? clave : `${cupo}|${clave}`;

  // Cuenta siempre, incluso lo que el cupo por IP ya iba a rechazar: si solo
  // contara lo que pasa, machacar desde una sola IP saldría gratis.
  if (ahora > compartida.hasta) {
    compartida.contador = 1;
    compartida.hasta = ahora + VENTANA_MS;
  } else {
    compartida.contador += 1;
    if (compartida.contador > TOPE_GLOBAL) return true;
  }

  const ventana = visto.get(claveDeCupo);
  if (!ventana || ahora > ventana.hasta) {
    visto.set(claveDeCupo, { contador: 1, hasta: ahora + VENTANA_MS });
    return false;
  }

  ventana.contador += 1;
  return ventana.contador > PETICIONES;
}

/** La respuesta estándar al pasarse, con el `Retry-After` que toca. */
export function respuestaLimite(): Response {
  return Response.json(
    { error: "Demasiadas peticiones. Espera un momento." },
    {
      status: 429,
      headers: {
        "Retry-After": String(Math.ceil(VENTANA_MS / 1000)),
        "Cache-Control": "no-store",
      },
    },
  );
}

/** Solo para las pruebas: deja el contador a cero entre casos. */
export function olvidarTodo(): void {
  visto.clear();
  compartidas.clear();
}

export const LIMITES = { PETICIONES, VENTANA_MS, MAX_IPS, TOPE_GLOBAL } as const;
