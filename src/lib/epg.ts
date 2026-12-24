import { isIP } from "node:net";
import { gunzipSync } from "node:zlib";
import { channelNameVariants, normalizeChannelName } from "./text";
import { paraRegistro } from "./url-segura";
import { paisDeCanal } from "./origenes";
import { crearCopias } from "./copia-en-memoria";
import { leerConTope } from "./leer-con-tope";

export interface EpgProgramme {
  title: string;
  start: number;
  stop: number;
}

export type EpgByChannel = Map<string, EpgProgramme[]>;

export interface EpgEntry {
  current: EpgProgramme | null;
  next: EpgProgramme | null;
}

export interface EpgGuide {
  programmesByChannel: EpgByChannel;
  // Normaliza nombre de canal -> id XMLTV. Sirve de respaldo cuando la
  // lista M3U no trae tvg-id (caso común en listas públicas grandes).
  idByName: Map<string, string>;
  /** `pais|nombre` limpio → ids XMLTV: «Canal 7» hay en cinco países, así que solo casa en el mismo. */
  idPorPais: Map<string, string[]>;
}

// Las guías compartidas cubren cientos de canales de varios países: sin tope,
// una función sin servidor se ahoga interpretándolas.
const MAX_EPG_BYTES = 15 * 1024 * 1024;
/** Tope tras descomprimir: un .gz pequeño puede expandirse a cientos de MB. */
const MAX_EPG_TEXT_BYTES = 150 * 1024 * 1024;
const MAX_PROGRAMMES = 200_000;
const MAX_CHANNELS = 50_000;

/** Corto: la guía es un adorno y la lista tiene que salir aunque no conteste. */
const EPG_TIMEOUT_MS = 5000;
/** Las que no son nuestras, menos aún: en frío, toda la portada las espera. */
const EPG_TIMEOUT_AJENA_MS = 2500;

/** Ya interpretadas. Cambian una vez al día y traen más de un día de programas: la de hace horas sirve. */
const copias = crearCopias<EpgGuide>({ frescaMs: 10 * 60_000, utilMs: 12 * 60 * 60_000, reintentoMs: 2 * 60_000 });

export interface FuenteDeGuia {
  url: string;
  /** La eligió quien controla la lista, no quien despliega: su dirección se comprueba. */
  deLaLista: boolean;
  /** Solo se pide si no hay ninguna de las nuestras. */
  respaldo?: true;
}

/** Varias guías a la vez; la que falle no tumba a las demás. */
export async function fetchGuias(fuentes: readonly FuenteDeGuia[]): Promise<EpgGuide | null> {
  const pedir = (unas: readonly FuenteDeGuia[]) =>
    Promise.all(unas.map((fuente) => copias(fuente.url, () => downloadAndParseEpg(fuente))));

  const principales = fuentes.filter((fuente) => !fuente.respaldo);
  const guias = await pedir(principales);
  const hayNuestra = principales.some((fuente, i) => !fuente.deLaLista && guias[i]);
  if (!hayNuestra) guias.push(...(await pedir(fuentes.filter((fuente) => fuente.respaldo))));
  return mezclaDe(guias.filter((guia): guia is EpgGuide => guia !== null));
}

/** Las mismas guías dan el mismo objeto: por él se sabe si algo cambió, y no se mezclan en cada petición. */
let ultimaMezcla: { de: readonly EpgGuide[]; junta: EpgGuide | null } | null = null;

function mezclaDe(guias: readonly EpgGuide[]): EpgGuide | null {
  // Una sola es ella misma, y no debe echar a la mezcla: se piden las dos cosas en cada visita.
  if (guias.length < 2) return guias[0] ?? null;
  const de = ultimaMezcla?.de ?? [];
  if (!ultimaMezcla || de.length !== guias.length || !de.every((guia, i) => guia === guias[i])) {
    ultimaMezcla = { de: guias, junta: combinarGuias(guias) };
  }
  return ultimaMezcla.junta;
}

/** Sin mezclar canales: con el mismo id manda la primera, o los programas se solaparían. */
export function combinarGuias(guias: readonly EpgGuide[]): EpgGuide | null {
  if (guias.length === 0) return null;
  if (guias.length === 1) return guias[0];
  const juntas: EpgGuide = { programmesByChannel: new Map(), idByName: new Map(), idPorPais: new Map() };
  for (const guia of guias) {
    for (const [id, programas] of guia.programmesByChannel) {
      if (!juntas.programmesByChannel.has(id)) juntas.programmesByChannel.set(id, programas);
    }
    for (const [clave, id] of guia.idByName) if (!juntas.idByName.has(clave)) juntas.idByName.set(clave, id);
    for (const [clave, ids] of guia.idPorPais) juntas.idPorPais.set(clave, [...(juntas.idPorPais.get(clave) ?? []), ...ids]);
  }
  return juntas;
}

/**
 * Una guía pública con https va por nombre: una IP suelta, o un nombre sin puntos, solo puede ser
 * de dentro. Mira el texto y no resuelve DNS: un nombre público que apunte a una IP interna pasa.
 * Lo que lo zanja es poner `EPG_URL`, y entonces el `url-tvg` de la lista no se usa.
 */
function hostInterno(hostname: string): boolean {
  const host = hostname.replace(/\.$/, "").toLowerCase();
  // `URL` ya deja en `127.0.0.1` las formas raras (`2130706433`, `0x7f.1`) y el IPv6 entre corchetes.
  if (host.startsWith("[") || isIP(host) !== 0 || !host.includes(".")) return true;
  return /\.(localhost|local|internal|home\.arpa)$/.test(host);
}

/** Solo `https:`, y de la lista nada de la red interna: sus títulos se pintarían en la guía. */
function direccionAceptable(url: string, deLaLista: boolean): boolean {
  if (!URL.canParse(url)) {
    console.error(`❌ La URL de la guía EPG no es válida — ${paraRegistro(url)}`);
    return false;
  }
  const { protocol, hostname } = new URL(url);
  if (protocol !== "https:") {
    console.error(`❌ Guía EPG rechazada: solo se aceptan URLs https — ${paraRegistro(url)}`);
    return false;
  }
  if (deLaLista && hostInterno(hostname)) {
    console.error(
      `❌ Guía EPG rechazada: la lista M3U apunta a una dirección interna — ${paraRegistro(url)}. ` +
        "Configura EPG_URL si esa guía es tuya.",
    );
    return false;
  }
  return true;
}

const MAX_REDIRECCIONES = 3;

/** Las redirecciones, a mano: una dirección buena podía mandar a una de dentro. */
async function pedirGuia(url: string, deLaLista: boolean, signal: AbortSignal): Promise<Response | null> {
  let destino = url;
  for (let salto = 0; salto <= MAX_REDIRECCIONES; salto++) {
    if (!direccionAceptable(destino, deLaLista)) return null;
    const res = await fetch(destino, { cache: "no-store", signal, redirect: "manual" });
    const siguiente = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!siguiente) return res;
    await res.body?.cancel();
    destino = URL.canParse(siguiente, destino) ? new URL(siguiente, destino).href : siguiente;
  }
  console.error(`❌ Guía EPG rechazada: demasiadas redirecciones — ${paraRegistro(url)}`);
  return null;
}

async function downloadAndParseEpg({ url, deLaLista, respaldo }: FuenteDeGuia): Promise<EpgGuide | null> {
  const espera = deLaLista || respaldo ? EPG_TIMEOUT_AJENA_MS : EPG_TIMEOUT_MS;
  try {
    const res = await pedirGuia(url, deLaLista, AbortSignal.timeout(espera));
    if (!res) return null;
    if (!res.ok) {
      console.error(`❌ La guía EPG respondió HTTP ${res.status} — ${paraRegistro(url)}`);
      return null;
    }

    const { bytes: buffer, entero } = await leerConTope(res, MAX_EPG_BYTES);
    if (!entero) {
      console.error(
        `❌ Guía EPG descartada: pasa de ${MAX_EPG_BYTES / 1024 / 1024} MB — ${paraRegistro(url)}. ` +
          "Configura EPG_URL con una guía más pequeña si quieres horarios."
      );
      return null;
    }

    const isGzip = buffer.length > 2 && buffer[0] === 0x1f && buffer[1] === 0x8b;
    const xml = isGzip
      ? gunzipSync(buffer, { maxOutputLength: MAX_EPG_TEXT_BYTES }).toString("utf-8")
      : buffer.toString("utf-8");

    return parseXmltv(xml);
  } catch (error) {
    const reason =
      error instanceof Error && error.name === "TimeoutError"
        ? `no respondió en ${espera / 1000}s (¿servidor dormido?)`
        : String(error);
    console.error(`❌ Guía EPG descartada: ${reason} — ${paraRegistro(url)}`);
    return null;
  }
}

function getAttr(attrs: string, name: string): string | null {
  const match = attrs.match(new RegExp(`\\b${name}="([^"]*)"`));
  return match ? match[1] : null;
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => caracter(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => caracter(parseInt(dec, 10)))
    .replace(/&amp;/g, "&")
    .trim();
}

/** Un código imposible (`&#x110000;`) no es nada: `fromCodePoint` lanza y se perdía la guía entera. */
function caracter(codigo: number): string {
  return codigo > 0 && codigo <= 0x10ffff ? String.fromCodePoint(codigo) : "";
}

/** Hasta el último cierre: sin esto, cada apertura sin cerrar recorría el resto del archivo. */
function hastaElUltimo(texto: string, cierre: string): string {
  return texto.slice(0, texto.lastIndexOf(cierre) + cierre.length);
}

function extractTitle(inner: string): string {
  const match = hastaElUltimo(inner, "</title>").match(/<title[^>]*>([\s\S]*?)<\/title>/);
  return match ? decodeXmlEntities(match[1]) : "";
}

/** `20260821183000 -0600` a milisegundos; sin desfase, UTC, como el resto de lectores XMLTV. */
function parseXmltvTime(value: string): number | null {
  const match = value.trim().match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-]\d{4})?$/);
  if (!match) return null;

  const [, y, mo, d, h, mi, s, tz] = match;
  const enUtc = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s));
  return enUtc - desfaseEnMs(tz);
}

/** `-0600` → -21.600.000 ms. Sin desfase, cero. */
function desfaseEnMs(tz: string | undefined): number {
  if (!tz) return 0;
  const signo = tz[0] === "-" ? -1 : 1;
  const minutos = Number(tz.slice(1, 3)) * 60 + Number(tz.slice(3, 5));
  return signo * minutos * 60_000;
}

/** Con regex y no con un parser XML: un árbol de decenas de MB ahogaría la función. */
export function parseXmltv(xml: string): EpgGuide {
  const { idPorNombre, idPorPais } = indexarCanales(hastaElUltimo(xml, "</channel>"));
  return {
    idByName: idPorNombre,
    idPorPais,
    programmesByChannel: indexarProgramas(hastaElUltimo(xml, "</programme>")),
  };
}

/** El país al final de un id XMLTV: `Canal 3.gt`, `Canal7.gt@SD` → `gt`. */
function paisDelId(id: string): string {
  const match = id.split("@")[0].trim().match(/\.([a-z]{2})$/i);
  return match ? match[1].toLowerCase() : "";
}

/** Sin país, sin lo que va tras « - » y sin paréntesis, para casar con el nombre de la lista. */
export function nombresLimpios(nombre: string): string[] {
  const sinPais = nombre.replace(/\.[a-z]{2}$/i, "").replace(/\./g, " ").trim();
  const formas = [sinPais, sinPais.split(" - ")[0], sinPais.replace(/\s*\([^)]*\)/g, "")];
  return [...new Set(formas.map((f) => f.trim()).filter(Boolean))];
}

/** Casi ninguna lista trae `tvg-id`: se empareja por nombre. Gana el primer `display-name`, el principal. */
function indexarCanales(xml: string): { idPorNombre: Map<string, string>; idPorPais: Map<string, string[]> } {
  const idPorNombre = new Map<string, string>();
  const idPorPais = new Map<string, string[]>();
  const canalRe = /<channel([^>]*)>([\s\S]*?)<\/channel>/g;
  let canal: RegExpExecArray | null;
  let vistos = 0;

  while (vistos < MAX_CHANNELS && (canal = canalRe.exec(xml))) {
    vistos++;
    const [, atributos, interior] = canal;
    const id = getAttr(atributos, "id")?.trim();
    if (!id) continue;

    const pais = paisDelId(id);
    const nombreRe = /<display-name[^>]*>([\s\S]*?)<\/display-name>/g;
    let nombre: RegExpExecArray | null;
    const nombres = [id];
    const conNombres = hastaElUltimo(interior, "</display-name>");
    while ((nombre = nombreRe.exec(conNombres))) {
      const texto = decodeXmlEntities(nombre[1]);
      nombres.push(texto);
      const clave = normalizeChannelName(texto);
      if (clave && !idPorNombre.has(clave)) idPorNombre.set(clave, id);
    }
    if (!pais) continue;
    for (const texto of nombres) {
      for (const limpio of nombresLimpios(texto)) {
        const clave = `${pais}|${normalizeChannelName(limpio)}`;
        const ids = idPorPais.get(clave);
        if (!ids) idPorPais.set(clave, [id]);
        else if (!ids.includes(id)) ids.push(id);
      }
    }
  }

  return { idPorNombre, idPorPais };
}

/** Id de canal → sus programas, descartando los que estén incompletos. */
function indexarProgramas(xml: string): EpgByChannel {
  const porCanal: EpgByChannel = new Map();
  const programaRe = /<programme([^>]*)>([\s\S]*?)<\/programme>/g;
  let programa: RegExpExecArray | null;
  let vistos = 0;

  while (vistos < MAX_PROGRAMMES && (programa = programaRe.exec(xml))) {
    vistos++;
    const entrada = leerPrograma(programa[1], programa[2]);
    if (!entrada) continue;

    const lista = porCanal.get(entrada.canalId);
    if (lista) lista.push(entrada.programa);
    else porCanal.set(entrada.canalId, [entrada.programa]);
  }

  return porCanal;
}

/** Sin canal, horas o título se descarta, en vez de guardar algo a medias. */
function leerPrograma(
  atributos: string,
  interior: string
): { canalId: string; programa: EpgProgramme } | null {
  const canalId = getAttr(atributos, "channel")?.trim().toLowerCase();
  const start = parseXmltvTime(getAttr(atributos, "start") ?? "");
  const stop = parseXmltvTime(getAttr(atributos, "stop") ?? "");
  const title = extractTitle(interior);

  if (!canalId || start == null || stop == null || !title) return null;
  return { canalId, programa: { title, start, stop } };
}

/** Todas las candidatas de más a menos segura: con varias guías, una puede traer programas viejos. */
function candidatos(guide: EpgGuide, tvgId: string, channelName: string): EpgProgramme[][] {
  const encontrados: EpgProgramme[][] = [];
  const anadir = (id: string | undefined) => {
    const lista = id ? guide.programmesByChannel.get(id.toLowerCase()) : undefined;
    if (lista && !encontrados.includes(lista)) encontrados.push(lista);
  };

  const byId = tvgId.trim().toLowerCase();
  if (byId) {
    anadir(byId);
    // Las listas estilo iptv-org marcan la señal en el id (`Canal3.gt@SD`)
    // mientras que la guía suele publicarlo sin ese sufijo.
    anadir(byId.split("@")[0]);
  }

  // Respaldo por nombre: la mayoría de listas públicas no traen tvg-id.
  for (const variant of channelNameVariants(channelName)) {
    anadir(guide.idByName.get(normalizeChannelName(variant)));
  }

  // Por nombre limpio y país: las guías por país (open-epg) ponen sus propios
  // ids, «Canal 7 - Televisiete.gt», que no se parecen al `tvg-id`.
  const pais = paisDeCanal({ nombre: channelName, tvgId });
  if (pais) {
    for (const variant of channelNameVariants(channelName)) {
      for (const id of guide.idPorPais.get(`${pais}|${normalizeChannelName(variant)}`) ?? []) anadir(id);
    }
  }

  return encontrados;
}

/** Para la parrilla: todo lo que toca la franja, también lo que empezó antes. */
export function programasEnFranja(
  guide: EpgGuide,
  tvgId: string,
  channelName: string,
  desde: number,
  hasta: number,
): EpgProgramme[] {
  for (const programmes of candidatos(guide, tvgId, channelName)) {
    const enFranja = programmes.filter((programme) => programme.stop > desde && programme.start < hasta);
    if (enFranja.length > 0) return enFranja.sort((a, b) => a.start - b.start);
  }
  return [];
}

export function getEpgEntry(guide: EpgGuide, tvgId: string, channelName: string, now: number): EpgEntry | null {
  for (const programmes of candidatos(guide, tvgId, channelName)) {
    let current: EpgProgramme | null = null;
    let next: EpgProgramme | null = null;
    for (const programme of programmes) {
      if (programme.start <= now && now < programme.stop) current = programme;
      if (programme.start > now && (!next || programme.start < next.start)) next = programme;
    }
    if (current || next) return { current, next };
  }
  return null;
}
