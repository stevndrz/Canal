import { CATEGORY_ORDER } from "@/lib/categories";
import type { Channel } from "@/lib/types";
import { esTema, temaPorNombre, type Tema } from "@/lib/temas";
import { REGIONES_ABIERTAS, anotarPais, regionDePais } from "@/lib/origenes";
import {
  claveDeRecuento,
  normalizarCasa,
  ordenarFichas,
  rielesDeInicio,
  TEMAS_DESTACADOS,
  type Ficha,
} from "@/lib/secciones-canales";
import { publicConfig } from "@/lib/config";
import { numerarCanales } from "@/lib/numeracion";

/**
 * Transporte de canales: tuplas sin nombres de clave ni lo deducible, con la categoría como
 * índice. Las claves repetidas eran ~850 KB de los 1,88 MB. `Channel` no cambia.
 */

/** Los datos de guía, que solo existen si hay EPG configurado. */
export type GuiaEmpaquetada = Pick<
  Channel,
  "currentProgram" | "nextProgram" | "currentStart" | "currentEnd" | "nextStart"
>;

/**
 * El quinto hueco es polimorfo: respaldo (`string`) sin guía, objeto de guía con ella.
 * Así un canal normal son cuatro valores. El segundo hueco depende de `PaqueteCanales.v`.
 */
export type CanalEmpaquetado =
  | [nombre: string, grupo: number, logoUrl: string, streamUrl: string]
  | [nombre: string, grupo: number, logoUrl: string, streamUrl: string, guia: GuiaEmpaquetada, respaldo?: string]
  | [nombre: string, grupo: number, logoUrl: string, streamUrl: string, respaldo: string];

/**
 * Tema, país y categoría de numeración por grupo, sin un campo nuevo por canal.
 * La categoría sigue porque de ella salen el número y la posición (el `id` de favoritos).
 */
export type ParEmpaquetado = [tema: number, pais: string, categoria: number];

/** En un recorte no se deducen posición ni número, así que viajan; arrays paralelos, solo en el pequeño. */
export interface RecorteCanales {
  /** Posición de cada canal dentro de la lista completa. De ahí sale el `id`. */
  posiciones: number[];
  /** Numeración vieja, para el JS anterior que puede convivir con esto por la caché del borde. */
  ordinales: number[];
  /** Numeración nueva (`numeracion.ts`); necesita la lista completa, así que la pone el servidor. */
  numeros?: number[];
}

export interface PaqueteCanales {
  /** Sin ella es la 1. El borde cachea `/api/canales`, así que JS y paquete pueden ser de versiones distintas. */
  v?: 2;
  /** Las categorías de numeración, una sola vez. */
  categorias: string[];
  /** Recuento de la lista completa aunque el paquete traiga pocos. */
  cuentas: number[];
  /** v2: los temas que aparecen, una vez. `pares[i][0]` apunta aquí. */
  temas?: string[];
  /** v2: tema × país × categoría. El segundo hueco de cada tupla apunta aquí. */
  pares?: ParEmpaquetado[];
  /** v2: recuento por par en la lista completa («Ver los 527» con doce viajando). */
  cuentasPares?: number[];
  /** Cuántos canales hay en total en la lista completa. */
  total: number;
  canales: CanalEmpaquetado[];
  /** Presente solo si el paquete está recortado. Ver `RecorteCanales`. */
  recorte?: RecorteCanales;
}

/** `tema` y `pais` solo existen en el servidor; `category` aún es la de numeración. */
export type CanalDeOrigen = Omit<Channel, "id" | "number"> & { tema?: string; pais?: string };

/** Objetos → tuplas. Categorías, temas y pares salen de lo que aparece, para no perder ninguno desconocido. */
export function empaquetarCanales(canales: CanalDeOrigen[]): PaqueteCanales {
  const indices = new Map<string, number>();
  const categorias: string[] = [];
  const cuentas: number[] = [];
  const indiceDeTema = new Map<string, number>();
  const temas: string[] = [];
  const indiceDePar = new Map<string, number>();
  const pares: ParEmpaquetado[] = [];
  const cuentasPares: number[] = [];

  const empaquetados = canales.map((canal): CanalEmpaquetado => {
    let indice = indices.get(canal.category);
    if (indice === undefined) {
      indice = categorias.length;
      indices.set(canal.category, indice);
      categorias.push(canal.category);
      cuentas.push(0);
    }
    cuentas[indice] += 1;

    const tema = canal.tema || temaPorNombre(canal.name);
    let indiceTema = indiceDeTema.get(tema);
    if (indiceTema === undefined) {
      indiceTema = temas.length;
      indiceDeTema.set(tema, indiceTema);
      temas.push(tema);
    }
    const pais = canal.pais ?? "";
    const clavePar = `${indiceTema}|${pais}|${indice}`;
    let par = indiceDePar.get(clavePar);
    if (par === undefined) {
      par = pares.length;
      indiceDePar.set(clavePar, par);
      pares.push([indiceTema, pais, indice]);
      cuentasPares.push(0);
    }
    cuentasPares[par] += 1;

    const guia = guiaDe(canal);
    const respaldo = canal.streamUrlBackup || undefined;
    if (guia && respaldo) return [canal.name, par, canal.logoUrl, canal.streamUrl, guia, respaldo];
    if (guia) return [canal.name, par, canal.logoUrl, canal.streamUrl, guia];
    // Sin guía el respaldo ocupa el quinto hueco como cadena: ver el tipo.
    if (respaldo) return [canal.name, par, canal.logoUrl, canal.streamUrl, respaldo];
    return [canal.name, par, canal.logoUrl, canal.streamUrl];
  });

  return {
    v: 2,
    categorias,
    cuentas,
    temas,
    pares,
    cuentasPares,
    total: empaquetados.length,
    canales: empaquetados,
  };
}

/** En la v1 el hueco es la categoría; en la v2 se pasa por el par. */
function categoriaDeTupla(paquete: PaqueteCanales, grupo: number): number {
  if (paquete.v === 2) return paquete.pares?.[grupo]?.[2] ?? -1;
  return grupo;
}

/** Categorías v1 que eran un tema; las demás no lo decían y se pregunta al nombre. */
const TEMA_DE_CATEGORIA_V1: Record<string, Tema> = {
  Deportes: "Deportes",
  Noticias: "Noticias",
  "Películas y series": "Películas y series",
  Documentales: "Documentales",
  Infantil: "Infantil",
  Música: "Música",
  Religión: "Religión",
  Entretenimiento: "Variedades",
};

/** Tema y país de una tupla, también si el paquete es v1. */
export function fichaDeTupla(paquete: PaqueteCanales, tupla: CanalEmpaquetado): Ficha {
  const [nombre, grupo] = tupla;
  if (paquete.v === 2) {
    const par = paquete.pares?.[grupo];
    const tema = par ? paquete.temas?.[par[0]] : undefined;
    return {
      nombre,
      tema: tema && esTema(tema) ? tema : temaPorNombre(nombre),
      pais: par?.[1] ?? "",
    };
  }
  const categoria = paquete.categorias[grupo] ?? "";
  return {
    nombre,
    tema: TEMA_DE_CATEGORIA_V1[categoria] ?? temaPorNombre(nombre),
    // Lo único que un paquete v1 sabe del país: la categoría Guatemala.
    pais: categoria === "Guatemala" ? "gt" : "",
  };
}

/** Los cinco campos de guía, o nada si el canal no trae ninguno. */
function guiaDe(canal: CanalDeOrigen): GuiaEmpaquetada | undefined {
  const guia: GuiaEmpaquetada = {};
  if (canal.currentProgram !== undefined) guia.currentProgram = canal.currentProgram;
  if (canal.nextProgram !== undefined) guia.nextProgram = canal.nextProgram;
  if (canal.currentStart !== undefined) guia.currentStart = canal.currentStart;
  if (canal.currentEnd !== undefined) guia.currentEnd = canal.currentEnd;
  if (canal.nextStart !== undefined) guia.nextStart = canal.nextStart;
  return Object.keys(guia).length > 0 ? guia : undefined;
}

/** Solo para el respaldo de la numeración vieja; las desconocidas van al final. */
function ordenDeCategoria(categoria: string): number {
  const indice = CATEGORY_ORDER.indexOf(categoria as (typeof CATEGORY_ORDER)[number]);
  return indice + 1 || CATEGORY_ORDER.length;
}

/**
 * Tuplas → `Channel[]` numerando en una sola pasada. El `id` es igual con paquete completo
 * o recortado (los favoritos son ids). `category` sale con el tema.
 */
/** Una cuenta por paquete: numerar ordena 4.816 nombres. */
const NUMEROS_DEL_PAQUETE = new WeakMap<PaqueteCanales, number[]>();

/** El número de cada canal del paquete COMPLETO, en su orden. Ver `numeracion.ts`. */
export function numerosDelPaquete(paquete: PaqueteCanales): number[] {
  let numeros = NUMEROS_DEL_PAQUETE.get(paquete);
  if (!numeros) {
    numeros = numerarCanales(
      paquete.canales.map((tupla) => ({
        nombre: tupla[0],
        pais: fichaDeTupla(paquete, tupla).pais,
        url: tupla[3],
      })),
    );
    NUMEROS_DEL_PAQUETE.set(paquete, numeros);
  }
  return numeros;
}

export function desempaquetarCanales(paquete: PaqueteCanales): Channel[] {
  const recorte = paquete.recorte;

  const canales = paquete.canales.map((tupla, indice) => {
    const [nombre, grupo, logoUrl, streamUrl, quinto, sexto] = tupla as unknown as [
      string,
      number,
      string,
      string,
      GuiaEmpaquetada | string | undefined,
      string | undefined,
    ];
    // Quinto como cadena = respaldo sin guía; como objeto = guía (y el sexto,
    // si es cadena, el respaldo).
    const guia = typeof quinto === "object" && quinto !== null ? (quinto as GuiaEmpaquetada) : undefined;
    const respaldo =
      typeof quinto === "string" ? quinto : typeof sexto === "string" ? sexto : undefined;
    const indiceCategoria = categoriaDeTupla(paquete, grupo);
    const categoria = paquete.categorias[indiceCategoria] ?? "Entretenimiento";
    const centena = ordenDeCategoria(categoria) * 100;
    const { tema, pais } = fichaDeTupla(paquete, tupla);

    // La numeración nueva (`numeracion.ts`). Con un recorte de un servidor
    // de antes, sin `numeros`, se cae a la vieja hasta que llegue la lista.
    let numero: number;
    if (recorte) {
      numero = recorte.numeros?.[indice] ?? centena + (recorte.ordinales[indice] ?? indice + 1);
    } else {
      numero = numerosDelPaquete(paquete)[indice];
    }

    const canal: Channel = {
      id: (recorte ? (recorte.posiciones[indice] ?? indice) : indice) + 1,
      name: nombre,
      number: String(numero),
      category: tema,
      logoUrl,
      streamUrl,
    };
    if (respaldo) canal.streamUrlBackup = respaldo;
    anotarPais(canal, pais);
    return guia ? Object.assign(canal, guia) : canal;
  });

  RECUENTOS_DE_LISTA.set(canales, recuentosDe(paquete));
  return canales;
}

/** Colgados del array: Inicio recibe canales, no el paquete, y necesita «Ver los 27 ›». */
const RECUENTOS_DE_LISTA = new WeakMap<Channel[], Map<string, number>>();

export function recuentosDeLista(canales: Channel[]): Map<string, number> | undefined {
  return RECUENTOS_DE_LISTA.get(canales);
}

/** Unos pocos canales sin perder los recuentos de la lista entera (son pocos números). */
export function recortarPaquete(paquete: PaqueteCanales, posiciones: number[]): PaqueteCanales {
  const buscadas = new Set(
    posiciones.filter((posicion) => posicion >= 0 && posicion < paquete.canales.length),
  );
  const orden = [...buscadas].sort((a, b) => a - b);

  // El ordinal sobre la lista completa: sobre el recorte daría 101, 102… para el 101, 340 y 512.
  const ordinales = new Map<number, number>();
  const vistos = new Map<number, number>();
  paquete.canales.forEach(([, grupo], posicion) => {
    const indiceCategoria = categoriaDeTupla(paquete, grupo);
    const dentro = (vistos.get(indiceCategoria) ?? 0) + 1;
    vistos.set(indiceCategoria, dentro);
    if (buscadas.has(posicion)) ordinales.set(posicion, dentro);
  });

  return {
    // Las tablas viajan enteras: son pocas y son lo que da los totales.
    ...(paquete.v === 2
      ? { v: 2 as const, temas: paquete.temas, pares: paquete.pares, cuentasPares: paquete.cuentasPares }
      : {}),
    categorias: paquete.categorias,
    cuentas: paquete.cuentas,
    total: paquete.total,
    canales: orden.map((posicion) => paquete.canales[posicion]),
    recorte: {
      posiciones: orden,
      ordinales: orden.map((posicion) => ordinales.get(posicion) ?? 1),
      numeros: orden.map((posicion) => numerosDelPaquete(paquete)[posicion]),
    },
  };
}

/** Lo que el servidor manda: en un solo sitio, para que las pantallas no pidan más de lo que viaja. */
export const QUE_SE_PINTA: CanalesQuePintan = { porSeccion: 8, grupos: 6, porGrupo: 20 };

export interface CanalesQuePintan {
  /** Cuántos canales enseña cada sección abierta de Canales antes de «Ver los N». */
  porSeccion: number;
  /** Cuántos rieles de canales pinta Inicio (ver `RIELES_DE_INICIO`). */
  grupos: number;
  /** Cuántos canales lleva cada uno de esos rieles. */
  porGrupo: number;
  /** Posiciones sueltas que hay que incluir igualmente (el canal de arranque). */
  ademas?: number[];
}

/** Unos de más por sección: caídos y casa mueven el orden en el aparato y el servidor no lo sabe. */
const HOLGURA_POR_SECCION = 4;

/** Una sola cuenta por paquete: el paquete se reutiliza cinco minutos. */
const POSICIONES_CALCULADAS = new WeakMap<PaqueteCanales, Map<string, number[]>>();

/** Lo que se pinta al abrir, ordenado con las mismas funciones que las pantallas. */
export function posicionesIniciales(
  paquete: PaqueteCanales,
  { porSeccion, grupos, porGrupo, ademas = [] }: CanalesQuePintan,
): number[] {
  const claveCalculo = `${porSeccion}|${grupos}|${porGrupo}|${ademas.join(",")}`;
  const guardadas = POSICIONES_CALCULADAS.get(paquete)?.get(claveCalculo);
  if (guardadas) return guardadas;

  const casa = normalizarCasa(publicConfig.canalesDeCasa);
  const posiciones = new Set<number>();
  const fichas = paquete.canales.map((tupla, posicion) => ({
    posicion,
    ficha: fichaDeTupla(paquete, tupla),
  }));
  const fichaDe = (item: { ficha: Ficha }) => item.ficha;

  for (const posicion of ademas) {
    if (posicion >= 0 && posicion < paquete.canales.length) posiciones.add(posicion);
  }

  // Las secciones abiertas de Canales: la casa sale sola, porque es lo
  // primero de cada orden curado.
  for (const region of REGIONES_ABIERTAS) {
    const deLaRegion = fichas.filter((item) => regionDePais(item.ficha.pais) === region);
    const cabeza = ordenarFichas(deLaRegion, fichaDe, casa).slice(
      0,
      porSeccion + casa.length + HOLGURA_POR_SECCION,
    );
    for (const { posicion } of cabeza) posiciones.add(posicion);
  }

  // Las secciones por tema son de cualquier país: no las cubre lo de arriba.
  for (const tema of TEMAS_DESTACADOS) {
    const delTema = fichas.filter((item) => item.ficha.tema === tema);
    const cabeza = ordenarFichas(delTema, fichaDe, casa).slice(
      0,
      porSeccion + casa.length + HOLGURA_POR_SECCION,
    );
    for (const { posicion } of cabeza) posiciones.add(posicion);
  }

  for (const { items } of rielesDeInicio(fichas, fichaDe, casa, { porRiel: porGrupo }).slice(0, grupos)) {
    for (const { posicion } of items) posiciones.add(posicion);
  }

  const resultado = [...posiciones].sort((a, b) => a - b);
  const porPaquete = POSICIONES_CALCULADAS.get(paquete) ?? new Map<string, number[]>();
  porPaquete.set(claveCalculo, resultado);
  POSICIONES_CALCULADAS.set(paquete, porPaquete);
  return resultado;
}

/** Por categoría y, con v2, por región y tema (`claveDeRecuento`). */
export function recuentosDe(paquete: PaqueteCanales): Map<string, number> {
  const recuentos = new Map(
    paquete.categorias.map((categoria, i) => [categoria, paquete.cuentas[i] ?? 0] as [string, number]),
  );
  if (paquete.v !== 2 || !paquete.pares) return recuentos;

  const sumar = (clave: string, cuantos: number) =>
    recuentos.set(clave, (recuentos.get(clave) ?? 0) + cuantos);
  paquete.pares.forEach(([indiceTema, pais], i) => {
    const cuantos = paquete.cuentasPares?.[i] ?? 0;
    const tema = paquete.temas?.[indiceTema] ?? "Otros";
    const region = regionDePais(pais);
    sumar(claveDeRecuento(region, null), cuantos);
    sumar(claveDeRecuento(region, tema), cuantos);
    sumar(claveDeRecuento(null, tema), cuantos);
    sumar(claveDeRecuento(null, null), cuantos);
  });
  return recuentos;
}
