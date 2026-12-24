import { mkdtemp, mkdir, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { enSuCarpeta, leerBiblioteca, rutasDeLaPelicula, videoDelSubtitulo } from "./biblioteca.mjs";

let raiz;
const AHORA = Date.now();
const viejo = new Date(AHORA - 60 * 60_000);

async function archivo(ruta, contenido = "x", reciente = false) {
  await mkdir(join(raiz, ruta, ".."), { recursive: true });
  await writeFile(join(raiz, ruta), contenido);
  if (!reciente) await utimes(join(raiz, ruta), viejo, viejo);
}

beforeEach(async () => {
  raiz = await mkdtemp(join(tmpdir(), "biblioteca-"));
});
afterEach(async () => {
  await rm(raiz, { recursive: true, force: true });
});

describe("leerBiblioteca", () => {
  it("lee películas sueltas con sus subtítulos, y en su carpeta", async () => {
    await archivo("Interstellar (2014).mkv", "video-interstellar");
    await archivo("Interstellar (2014).es.srt", "1\n00:00:01,000 --> 00:00:02,000\nHola\n");
    await archivo("Interstellar (2014).en.forced.srt", "sub en");
    await archivo("Otra cosa.srt", "no es de nadie");
    await archivo("Coco/coco.2017.1080p.web.mkv", "video-coco-grande-grande");
    await archivo("Coco/sample.mkv", "muestra");
    await archivo("Coco/Coco.Spanish.Latino.srt", "sub coco");
    await archivo("subidas/the-hunger-games-catching-fire.mkv", "video-catching");

    const { peliculas, saltadas } = await leerBiblioteca(raiz, { ahora: AHORA });
    const porId = Object.fromEntries(peliculas.map((p) => [p.id, p]));
    expect(Object.keys(porId).sort()).toEqual(["coco", "interstellar", "the-hunger-games-catching-fire"]);

    expect(porId.interstellar.anio).toBe(2014);
    expect(porId.interstellar.subtitulos.map((s) => s.etiqueta).sort()).toEqual(["Español", "Inglés (forzados)"]);
    expect(porId.coco.video.nombre).toBe("coco.2017.1080p.web.mkv");
    expect(porId.coco.subtitulos.map((s) => s.etiqueta)).toEqual(["Español latino"]);
    expect(porId["the-hunger-games-catching-fire"].subtitulos).toEqual([]);
    expect(saltadas).toEqual([]);
  });

  it("no toca lo que se está descargando", async () => {
    await archivo("Nueva.2024.mkv", "aun bajando", true);
    await archivo("Otra.2024.mkv.part", "a medias");
    const { peliculas, saltadas } = await leerBiblioteca(raiz, { ahora: AHORA });
    expect(peliculas).toEqual([]);
    expect(saltadas.map((s) => s.motivo)).toEqual(
      expect.arrayContaining([expect.stringMatching(/copiando o descargando/), "descarga a medias"]),
    );
  });

  it("la huella cambia si el archivo cambia, y no si solo se renombra", async () => {
    await archivo("A.mkv", "contenido uno");
    const [a] = (await leerBiblioteca(raiz, { ahora: AHORA })).peliculas;
    await rm(join(raiz, "A.mkv"));
    await archivo("B.mkv", "contenido uno");
    const [b] = (await leerBiblioteca(raiz, { ahora: AHORA })).peliculas;
    expect(b.video.huella).toBe(a.video.huella);
    await archivo("B.mkv", "contenido dos");
    const [c] = (await leerBiblioteca(raiz, { ahora: AHORA })).peliculas;
    expect(c.video.huella).not.toBe(a.video.huella);
  });

  it("dos copias de la misma película: se queda la más grande y se avisa", async () => {
    await archivo("Coco.2017.720p.mkv", "pequeña");
    await archivo("Coco (2017).mkv", "la grande, la buena");
    const { peliculas, saltadas } = await leerBiblioteca(raiz, { ahora: AHORA });
    expect(peliculas).toHaveLength(1);
    expect(peliculas[0].video.nombre).toBe("Coco (2017).mkv");
    expect(saltadas[0].motivo).toMatch(/otra copia/);
  });
});

describe("de qué película es cada subtítulo", () => {
  const VIDEOS = ["Toy Story.mkv", "Toy Story 2.mkv", "Up.mkv"];

  it("con una saga gana el nombre más largo, no el primero que casa", () => {
    expect(videoDelSubtitulo("Toy Story.es.srt", VIDEOS)).toBe("Toy Story.mkv");
    expect(videoDelSubtitulo("Toy Story 2.es.srt", VIDEOS)).toBe("Toy Story 2.mkv");
    expect(videoDelSubtitulo("toy story 2 latino.srt", VIDEOS)).toBe("Toy Story 2.mkv");
    expect(videoDelSubtitulo("Upgrade.es.srt", VIDEOS)).toBeNull();
  });

  it("el de una secuela que no está no se le da a la primera", () => {
    for (const ajeno of ["Toy Story 3.es.srt", "Toy Story 3 (2010).es.srt", "Toy Story IV.srt", "Toy Story Parte Dos.srt", "Toy Story.4.2019.es.srt"]) {
      expect(videoDelSubtitulo(ajeno, ["Toy Story.mkv"]), ajeno).toBeNull();
    }
    for (const suyo of ["Toy Story 1080p.es.srt", "Toy Story Español.srt", "Toy Story.es.2.srt", "Toy Story.1995.es.srt"]) {
      expect(videoDelSubtitulo(suyo, ["Toy Story.mkv"]), suyo).toBe("Toy Story.mkv");
    }
  });

  it("en la biblioteca cada una se queda con los suyos, también si la otra se está bajando", async () => {
    await archivo("Toy Story.mkv", "uno");
    await archivo("Toy Story.es.srt", "sub 1");
    await archivo("Toy Story 2.mkv", "dos!");
    await archivo("Toy Story 2.es.srt", "sub 2");
    await archivo("Coco.mkv", "coco!");
    await archivo("Coco Remix.mkv.part", "bajando");
    await archivo("Coco Remix.es.srt", "sub remix");
    const { peliculas } = await leerBiblioteca(raiz, { ahora: AHORA });
    const subs = Object.fromEntries(peliculas.map((p) => [p.video.nombre, p.subtitulos.map((s) => s.nombre)]));
    expect(subs).toEqual({ "Toy Story.mkv": ["Toy Story.es.srt"], "Toy Story 2.mkv": ["Toy Story 2.es.srt"], "Coco.mkv": [] });
  });

  it("una carpeta con dos vídeos usa el mayor, sin los subtítulos del otro, y avisa", async () => {
    await archivo("Saga/Shrek.mkv", "la pequeña");
    await archivo("Saga/Shrek 2.mkv", "la más grande de las dos");
    await archivo("Saga/Shrek.es.srt", "sub 1");
    await archivo("Saga/Shrek 2.es.srt", "sub 2");
    await archivo("Saga/spanish.srt", "sin dueño claro");
    const { peliculas, saltadas } = await leerBiblioteca(raiz, { ahora: AHORA });
    expect(peliculas).toHaveLength(1);
    expect(peliculas[0].video.nombre).toBe("Shrek 2.mkv");
    expect(peliculas[0].subtitulos.map((s) => s.nombre).sort()).toEqual(["Shrek 2.es.srt", "spanish.srt"]);
    expect(saltadas).toEqual([{ ruta: join(raiz, "Saga/Shrek.mkv"), motivo: expect.stringMatching(/el vídeo más grande/) }]);
  });
});

describe("qué se borra con una película", () => {
  /** Los nombres de lo que iría a la Papelera, relativos a la carpeta. */
  async function alBorrar(id) {
    const { peliculas } = await leerBiblioteca(raiz, { ahora: AHORA });
    const rutas = await rutasDeLaPelicula(peliculas.find((p) => p.id === id), raiz);
    return rutas.map((r) => r.slice(raiz.length + 1).replaceAll("\\", "/")).sort();
  }

  it("suelta: el vídeo y sus subtítulos, no los de la secuela", async () => {
    await archivo("Toy Story.mkv", "uno");
    await archivo("Toy Story.es.srt", "sub 1");
    await archivo("Toy Story 2.es.srt", "sub 2");
    expect(await alBorrar("toy-story")).toEqual(["Toy Story.es.srt", "Toy Story.mkv"]);
  });

  it("en `subidas` viven muchas: nunca se va la carpeta", async () => {
    await archivo("subidas/Coco.mkv", "coco");
    await archivo("subidas/Coco.es.srt", "sub coco");
    await archivo("subidas/Up.mkv", "up!");
    expect(await alBorrar("coco")).toEqual(["subidas/Coco.es.srt", "subidas/Coco.mkv"]);
    // Aunque sea la última que queda.
    await rm(join(raiz, "subidas/Up.mkv"));
    expect(await alBorrar("coco")).toEqual(["subidas/Coco.es.srt", "subidas/Coco.mkv"]);
  });

  it("en su carpeta: la carpeta entera, con su muestra y su nfo", async () => {
    await archivo("Dune/dune.2021.mkv", "la película");
    await archivo("Dune/sample.mkv", "muestra");
    await archivo("Dune/dune.nfo", "info");
    expect(await alBorrar("dune")).toEqual(["Dune"]);
  });

  it("si la carpeta guarda otro vídeo, aunque sea dentro o a medio bajar, solo lo suyo", async () => {
    await archivo("Saga/Shrek 2.mkv", "la más grande de las dos");
    await archivo("Saga/Shrek 2.es.srt", "sub 2");
    await archivo("Saga/Extras/Shrek 3.mkv.part", "bajando");
    expect(await alBorrar("saga")).toEqual(["Saga/Shrek 2.es.srt", "Saga/Shrek 2.mkv"]);
  });

  it("enSuCarpeta: ni la raíz ni `subidas`, y aguanta la barra final", () => {
    expect(enSuCarpeta(join(raiz, "Coco", "c.mkv"), raiz + "/")).toBe(true);
    expect(enSuCarpeta(join(raiz, "c.mkv"), raiz)).toBe(false);
    expect(enSuCarpeta(join(raiz, "Subidas", "c.mkv"), raiz)).toBe(false);
    expect(enSuCarpeta(join(raiz, "a", "b", "c.mkv"), raiz)).toBe(false);
  });
});
