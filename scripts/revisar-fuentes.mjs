#!/usr/bin/env node
/**
 * Revisa canales oficiales, la guía diaria y los dominios de cine; sale con 1 si algo cayó
 * (el flujo semanal abre un issue). Lee los .ts como texto para no arrastrar los alias de Next.
 *
 *   node scripts/revisar-fuentes.mjs            → informe en Markdown
 *   node scripts/revisar-fuentes.mjs --salida informe.md
 */
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const RAIZ = new URL("..", import.meta.url);
const leer = (ruta) => readFileSync(new URL(ruta, RAIZ), "utf8");
const TIEMPO_MS = 15_000;
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36";
/** Película de prueba para las plantillas de cine: Matrix, la tienen todos. */
const TMDB_PRUEBA = "603";

/** Las páginas de directo de Chapin TV, por id de su plataforma. */
const PAGINAS_CHAPIN = {
  i8bocdjcqa5r: "https://www.chapintv.com/envivo-canal-3/",
  hm8maie2jnn2: "https://www.chapintv.com/envivo-canal-7/",
  by1ualyjwslr: "https://www.chapintv.com/envivo-canal-23/",
};

async function pedir(url, extra = {}) {
  try {
    const r = await fetch(url, {
      headers: { "user-agent": UA, ...extra },
      redirect: "follow",
      signal: AbortSignal.timeout(TIEMPO_MS),
    });
    const texto = await r.text();
    return { estado: r.status, texto, cabeceras: r.headers };
  } catch (error) {
    return { estado: 0, texto: "", error: error?.cause?.code || error?.name || String(error) };
  }
}

async function revisarM3u8(url) {
  const r = await pedir(url, { origin: "https://canalcasa.invalid" });
  const ok = r.estado === 200 && r.texto.trimStart().startsWith("#EXTM3U");
  const cors = r.cabeceras?.get("access-control-allow-origin") === "*";
  const detalle = r.error ? r.error : `HTTP ${r.estado}${ok && !cors ? ", sin CORS" : ""}`;
  return { ok: ok && cors, detalle };
}

async function revisarCanales() {
  const fuente = leer("src/lib/fuentes-oficiales.ts");
  const filas = [...fuente.matchAll(/"([a-z0-9]+\.gt)":\s*deChapinTv\("([a-z0-9]+)"\)/g)];
  if (filas.length === 0) return [{ nombre: "fuentes-oficiales.ts", ok: false, detalle: "no se encontró ningún canal (¿cambió el formato?)" }];

  const principal = (id) => `https://ddycmnicl95kp.cloudfront.net/live/${id}/master.m3u8`;
  const respaldo = (id) => `https://d6qmllupbc5d2.cloudfront.net/hls/${id}/index.m3u8`;

  return Promise.all(
    filas.map(async ([, canal, id]) => {
      const [p, s] = await Promise.all([revisarM3u8(principal(id)), revisarM3u8(respaldo(id))]);
      const avisos = [];
      if (!p.ok) avisos.push(`principal: ${p.detalle}`);
      if (!s.ok) avisos.push(`respaldo: ${s.detalle}`);

      const pagina = PAGINAS_CHAPIN[id];
      if (pagina) {
        const web = await pedir(pagina);
        const anunciada = web.texto.match(/"streamUrl":"([^"]*)"/)?.[1]?.replaceAll("\\/", "/") ?? "";
        if (!anunciada) avisos.push(`la web no trae streamUrl (${web.error || `HTTP ${web.estado}`})`);
        else if (!anunciada.split("#")[0].includes(`/${id}/`)) avisos.push(`la web ahora usa ${anunciada}`);
      }
      return { nombre: canal, ok: avisos.length === 0, detalle: avisos.join("; ") || "principal y respaldo 200 #EXTM3U" };
    }),
  );
}

async function revisarGuia() {
  const url = leer("src/lib/fuentes-guia.ts").match(/GUIA_DIARIA\s*=\s*"([^"]+)"/)?.[1];
  if (!url) return [{ nombre: "fuentes-guia.ts", ok: false, detalle: "no se encontró GUIA_DIARIA (¿cambió el formato?)" }];
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(TIEMPO_MS) });
    if (!r.ok) return [{ nombre: "guía diaria", ok: false, detalle: `HTTP ${r.status}` }];
    const xml = gunzipSync(Buffer.from(await r.arrayBuffer())).toString("utf8");
    const fecha = xml.match(/<tv\b[^>]*\bdate="(\d{4})(\d{2})(\d{2})"/);
    const programas = (xml.match(/<programme\b/g) ?? []).length;
    const dias = fecha ? (Date.now() - Date.UTC(+fecha[1], +fecha[2] - 1, +fecha[3])) / 86_400_000 : Infinity;
    const avisos = [];
    if (dias > 2) avisos.push(fecha ? `es de hace ${Math.floor(dias)} días: ¿se paró guia.yml?` : "sin fecha");
    if (programas < 1000) avisos.push(`solo ${programas} programas`);
    return [{ nombre: "guía diaria", ok: avisos.length === 0, detalle: avisos.join("; ") || `${programas} programas, del ${fecha.slice(1).join("-")}` }];
  } catch (error) {
    return [{ nombre: "guía diaria", ok: false, detalle: error?.cause?.code || error?.name || String(error) }];
  }
}

async function revisarCine() {
  const fuente = leer("src/lib/catalog/providers.ts");
  const bloques = [...fuente.matchAll(/id:\s*"([^"]+)",\s*movie:\s*[`"]([^`"]+)[`"]/g)];
  if (bloques.length === 0) return [{ nombre: "providers.ts", ok: false, detalle: "no se encontró ningún servidor (¿cambió el formato?)" }];

  return Promise.all(
    bloques.map(async ([, id, plantilla]) => {
      // Con una clave interpolada (`${…}`) no se puede armar la URL: basta el dominio.
      const url = plantilla.includes("${") ? new URL(plantilla.split("?")[0]).origin + "/" : plantilla.replaceAll("{tmdbId}", TMDB_PRUEBA);
      const r = await pedir(url);
      const reto = r.cabeceras?.get("cf-mitigated") === "challenge";
      const ok = r.estado > 0 && (r.estado < 400 || reto);
      const detalle = r.error || `HTTP ${r.estado}${reto ? " (reto de Cloudflare: normal)" : ""}`;
      return { nombre: id, ok, detalle };
    }),
  );
}

const [canales, guia, cine] = await Promise.all([revisarCanales(), revisarGuia(), revisarCine()]);
const tabla = (filas) => ["| | Fuente | Detalle |", "|---|---|---|", ...filas.map((f) => `| ${f.ok ? "✅" : "❌"} | ${f.nombre} | ${f.detalle} |`)].join("\n");
const caidos = [...canales, ...guia, ...cine].filter((f) => !f.ok);
const informe = [
  `## Revisión de fuentes — ${new Date().toISOString().slice(0, 10)}`,
  caidos.length ? `**${caidos.length} caída(s):** ${caidos.map((f) => f.nombre).join(", ")}` : "Todo responde.",
  "### Canales de Guatemala",
  tabla(canales),
  "### Guía de programación",
  tabla(guia),
  "### Servidores de cine (solo dominio: un ✅ no garantiza que reproduzca)",
  tabla(cine),
  "_Revisado desde fuera de Guatemala: lo que solo falla en casa no se ve aquí._",
].join("\n\n");

const i = process.argv.indexOf("--salida");
if (i > 0 && process.argv[i + 1]) writeFileSync(process.argv[i + 1], informe + "\n");
console.log(informe);
process.exitCode = caidos.length ? 1 : 0;
