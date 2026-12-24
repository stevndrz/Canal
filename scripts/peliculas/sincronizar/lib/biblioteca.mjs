import { createHash } from "node:crypto";
import { open, readdir, readFile, stat } from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";
import { infoSubtitulo, slug, tituloDelNombre } from "./nombres.mjs";

/**
 * La carpeta del PC, fuente de verdad. Vale suelta (con los .srt que empiezan igual) o en su
 * carpeta (el título sale de ella). `subidas\` se lee como una más: ya está en la nube.
 */

export const VIDEOS = new Set([".mkv", ".mp4", ".m4v", ".mov", ".avi", ".webm", ".ts"]);
export const SUBTITULOS = new Set([".srt", ".vtt", ".ass", ".ssa"]);
/** Lo que deja a medias un navegador o un cliente de torrent. */
const A_MEDIAS = /\.(part|crdownload|!qb|!ut|tmp|download|opdownload)$/i;
/** Carpetas propias de la herramienta, que no son películas. */
const IGNORADAS = new Set([".canalcasa", "_trabajo", "$recycle.bin"]);
/** Un vídeo tocado hace menos de esto puede estar descargándose todavía. */
export const QUIETO_MS = 2 * 60_000;
/** Muestras que traen algunas descargas: no son la película. */
const MUESTRA = /(^|[\s._-])(sample|muestra|trailer)([\s._-]|$)/i;
/** De todas, no de una: los vídeos van sueltos, como en la raíz. */
const SUBIDAS = "subidas";
/** Tras el nombre viene otro número o parte: «Toy Story» no es «Toy Story 2» ni «Dune Parte Dos». */
const SECUELA = /^ (\d{1,2}|[ivx]{1,4}|partes?|part|vol|volumen)\b|^\.\d{1,2}[. ](19|20)\d\d\b/i;

const esVideo = (nombre) => VIDEOS.has(extname(nombre).toLowerCase());
const esSubtitulo = (nombre) => SUBTITULOS.has(extname(nombre).toLowerCase());

/** ¿Vive en la carpeta de su película? En la raíz y en `subidas` hay varias juntas. */
export function enSuCarpeta(rutaVideo, raiz) {
  const carpeta = resolve(dirname(rutaVideo));
  return dirname(carpeta) === resolve(raiz) && basename(carpeta).toLowerCase() !== SUBIDAS;
}

/**
 * El vídeo de un subtítulo por el nombre, o `null`: «Toy Story 2.es.srt» también empieza como
 * «Toy Story.mkv», así que entre los de la carpeta gana el nombre más largo.
 */
export function videoDelSubtitulo(subtitulo, videos) {
  const nombre = basename(subtitulo).toLowerCase();
  let mejor = null;
  let largo = 0;
  for (const video of videos) {
    const base = basename(video, extname(video)).toLowerCase();
    if (base.length <= largo || !nombre.startsWith(base)) continue;
    const resto = nombre.slice(base.length);
    if (!/^[. ]/.test(resto) || SECUELA.test(resto)) continue;
    mejor = video;
    largo = base.length;
  }
  return mejor;
}

/**
 * Lo que se borra del PC con una película: su carpeta solo si no guarda otro vídeo; si no, el suyo
 * y sus subtítulos. Mandaba `subidas` o una saga entera a la Papelera por una sola.
 */
export async function rutasDeLaPelicula({ video, subtitulos }, raiz) {
  const carpeta = dirname(video.ruta);
  if (enSuCarpeta(video.ruta, raiz)) {
    // Sin poder mirar dentro, se borra lo mínimo.
    const dentro = await readdir(carpeta, { recursive: true }).catch(() => null);
    const otros = dentro?.filter((n) => esVideo(n.replace(A_MEDIAS, "")) && !MUESTRA.test(basename(n)) && join(carpeta, n) !== video.ruta);
    if (otros?.length === 0) return [carpeta];
  }
  return [video.ruta, ...subtitulos.map((s) => s.ruta)];
}

/** Tamaño + primeros y últimos 4 MB: leer varios GB tardaría un minuto por película. */
export async function huellaDeVideo(ruta, tamano) {
  const trozo = 4 * 1024 * 1024;
  const hash = createHash("sha256").update(String(tamano));
  const archivo = await open(ruta, "r");
  try {
    const leer = async (desde, cuanto) => {
      const buf = Buffer.alloc(cuanto);
      const { bytesRead } = await archivo.read(buf, 0, cuanto, desde);
      hash.update(buf.subarray(0, bytesRead));
    };
    await leer(0, Math.min(trozo, tamano));
    if (tamano > trozo) await leer(Math.max(trozo, tamano - trozo), Math.min(trozo, tamano - trozo));
  } finally {
    await archivo.close();
  }
  return hash.digest("hex").slice(0, 16);
}

export async function huellaDeArchivo(ruta) {
  return createHash("sha256").update(await readFile(ruta)).digest("hex").slice(0, 16);
}

async function entradas(carpeta) {
  try {
    return await readdir(carpeta, { withFileTypes: true });
  } catch {
    return [];
  }
}

async function datosSub(ruta) {
  const nombre = basename(ruta);
  return { ruta, nombre, huella: await huellaDeArchivo(ruta), ...infoSubtitulo(nombre) };
}

/** Las películas de `raiz` y lo saltado con su motivo; `ahora` inyectado para las pruebas. */
export async function leerBiblioteca(raiz, { ahora = Date.now() } = {}) {
  const peliculas = [];
  const saltadas = [];

  const considerar = async (rutaVideo, titulacion, subtitulos) => {
    const info = await stat(rutaVideo);
    if (ahora - info.mtimeMs < QUIETO_MS) {
      saltadas.push({ ruta: rutaVideo, motivo: "se está copiando o descargando (se tocó hace menos de 2 min)" });
      return;
    }
    const { titulo, anio } = tituloDelNombre(titulacion);
    peliculas.push({
      titulo,
      anio,
      id: slug(titulo),
      video: { ruta: rutaVideo, nombre: basename(rutaVideo), tamano: info.size, huella: await huellaDeVideo(rutaVideo, info.size) },
      subtitulos: await Promise.all(subtitulos.map(datosSub)),
    });
  };

  /** Una carpeta con vídeos sueltos (la raíz, `subidas`). */
  const sueltos = async (carpeta) => {
    const lista = await entradas(carpeta);
    const archivos = lista.filter((e) => e.isFile()).map((e) => e.name);
    const subs = archivos.filter(esSubtitulo);
    // Los que se están bajando también cuentan: sus subtítulos no son de la anterior.
    const videos = archivos.map((n) => n.replace(A_MEDIAS, "")).filter(esVideo);
    for (const nombre of archivos) {
      if (A_MEDIAS.test(nombre)) {
        if (esVideo(nombre.replace(A_MEDIAS, ""))) {
          saltadas.push({ ruta: join(carpeta, nombre), motivo: "descarga a medias" });
        }
        continue;
      }
      if (!esVideo(nombre) || MUESTRA.test(nombre)) continue;
      const suyos = subs.filter((s) => videoDelSubtitulo(s, videos) === nombre);
      await considerar(join(carpeta, nombre), nombre, suyos.map((s) => join(carpeta, s)));
    }
    return lista;
  };

  /** Una carpeta por película: la mayor es la película, con los subtítulos que no sean de otro vídeo. */
  const deUnaPelicula = async (carpeta) => {
    const lista = (await entradas(carpeta)).filter((e) => e.isFile());
    const videos = [];
    for (const e of lista) {
      if (A_MEDIAS.test(e.name)) {
        saltadas.push({ ruta: join(carpeta, e.name), motivo: "descarga a medias" });
        continue;
      }
      if (esVideo(e.name) && !MUESTRA.test(e.name)) {
        videos.push({ ruta: join(carpeta, e.name), tamano: (await stat(join(carpeta, e.name))).size });
      }
    }
    if (videos.length === 0) return;
    videos.sort((a, b) => b.tamano - a.tamano);
    const [pelicula, ...otros] = videos.map((v) => v.ruta);
    for (const ruta of otros) {
      saltadas.push({ ruta, motivo: `en «${basename(carpeta)}» se usa el vídeo más grande; si es otra película, ponla en su propia carpeta` });
    }
    const subs = lista
      .filter((e) => esSubtitulo(e.name))
      .map((e) => join(carpeta, e.name))
      .filter((s) => [null, pelicula].includes(videoDelSubtitulo(s, [pelicula, ...otros])));
    await considerar(pelicula, basename(carpeta), subs);
  };

  const raizLista = await sueltos(raiz);
  for (const e of raizLista) {
    if (!e.isDirectory() || IGNORADAS.has(e.name.toLowerCase())) continue;
    if (e.name.toLowerCase() === SUBIDAS) await sueltos(join(raiz, e.name));
    else await deUnaPelicula(join(raiz, e.name));
  }

  // Dos archivos que dan el mismo título (dos versiones de lo mismo): se
  // queda el más grande y se avisa del otro, en vez de subir los dos.
  const porId = new Map();
  for (const p of peliculas) {
    const otra = porId.get(p.id);
    if (!otra) porId.set(p.id, p);
    else {
      const [queda, sobra] = p.video.tamano > otra.video.tamano ? [p, otra] : [otra, p];
      porId.set(p.id, queda);
      saltadas.push({ ruta: sobra.video.ruta, motivo: `otra copia de «${queda.titulo}» (se usa ${queda.video.nombre})` });
    }
  }
  return { peliculas: [...porId.values()], saltadas };
}
