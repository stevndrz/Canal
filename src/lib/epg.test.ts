import { afterEach, describe, expect, it, vi } from "vitest";
import { combinarGuias, fetchGuias, getEpgEntry, nombresLimpios, parseXmltv } from "./epg";

/** Una guía mínima pero realista, con las rarezas que traen las de verdad. */
const GUIA = `<?xml version="1.0" encoding="UTF-8"?>
<tv>
  <channel id="Canal3.gt">
    <display-name>Canal 3</display-name>
    <display-name>Canal Tres</display-name>
  </channel>
  <channel id="Canal7.gt">
    <display-name>Canal 7 HD</display-name>
  </channel>
  <channel><display-name>Sin id</display-name></channel>

  <programme channel="Canal3.gt" start="20260821180000 -0600" stop="20260821190000 -0600">
    <title>Noticiero</title>
  </programme>
  <programme channel="Canal3.gt" start="20260821190000 -0600" stop="20260821200000 -0600">
    <title>Pel&#237;cula de la noche</title>
  </programme>
  <programme channel="Canal7.gt" start="20260821180000" stop="20260821190000">
    <title>Moralejas</title>
  </programme>
  <programme channel="Canal3.gt" start="malo" stop="peor"><title>Descartado</title></programme>
  <programme channel="Canal3.gt" start="20260821200000 -0600" stop="20260821210000 -0600"></programme>
</tv>`;

const guia = parseXmltv(GUIA);

/** 21 ago 2026, 18:30 en Guatemala (UTC-6) = 00:30 UTC del 22. */
const DURANTE_NOTICIERO = Date.UTC(2026, 7, 22, 0, 30);

describe("parseXmltv", () => {
  it("indexa los canales por nombre normalizado", () => {
    // Los dos `display-name` del mismo canal apuntan al mismo id.
    expect(guia.idByName.get("canal3")).toBe("Canal3.gt");
    expect(guia.idByName.get("canaltres")).toBe("Canal3.gt");
    // `HD` es sufijo de calidad y se descarta al normalizar.
    expect(guia.idByName.get("canal7")).toBe("Canal7.gt");
  });

  it("descarta un canal sin id en vez de romper la pasada", () => {
    expect(guia.idByName.get("sinid")).toBeUndefined();
    // Y los que sí tienen id siguen ahí: la pasada no se detuvo.
    expect(guia.idByName.size).toBe(3);
  });

  it("descarta programas incompletos", () => {
    const programas = guia.programmesByChannel.get("canal3.gt") ?? [];
    // Cuatro `<programme>` de Canal 3, pero uno tiene fechas inválidas y otro
    // no tiene título: quedan dos.
    expect(programas).toHaveLength(2);
    expect(programas.map((p) => p.title)).toEqual(["Noticiero", "Película de la noche"]);
  });

  it("decodifica las entidades XML del título", () => {
    const programas = guia.programmesByChannel.get("canal3.gt") ?? [];
    expect(programas[1].title).toBe("Película de la noche");
  });

  it("aplica el desfase horario, y sin él interpreta UTC", () => {
    const conDesfase = guia.programmesByChannel.get("canal3.gt")![0];
    const sinDesfase = guia.programmesByChannel.get("canal7.gt")![0];
    // 18:00 en UTC-6 son las 00:00 UTC del día siguiente.
    expect(conDesfase.start).toBe(Date.UTC(2026, 7, 22, 0, 0, 0));
    // Sin desfase, 18:00 son las 18:00 UTC del mismo día.
    expect(sinDesfase.start).toBe(Date.UTC(2026, 7, 21, 18, 0, 0));
  });
});

describe("parseXmltv con guías rotas", () => {
  it("una entidad imposible no tumba la guía entera", () => {
    const rota = parseXmltv(`<tv><channel id="a"><display-name>A &#x110000;&#0;</display-name></channel>
      <programme channel="a" start="20260821180000" stop="20260821190000"><title>Cine &#99999999; de &#x41;yer</title></programme></tv>`);
    expect(rota.programmesByChannel.get("a")?.[0].title).toBe("Cine  de Ayer");
  });

  it("miles de aperturas sin cerrar no la dejan pensando", () => {
    const suelto = '<programme channel="a" start="20260821180000" stop="20260821190000"><title>'.repeat(20_000);
    const antes = performance.now();
    const guia = parseXmltv(`${suelto}Uno</title></programme>${suelto}${"<channel>".repeat(100_000)}`);
    expect(performance.now() - antes).toBeLessThan(1000);
    expect(guia.programmesByChannel.get("a")).toHaveLength(1);
  });
});

describe("getEpgEntry", () => {
  it("encuentra el programa actual y el siguiente por id", () => {
    const entrada = getEpgEntry(guia, "Canal3.gt", "", DURANTE_NOTICIERO);
    expect(entrada?.current?.title).toBe("Noticiero");
    expect(entrada?.next?.title).toBe("Película de la noche");
  });

  it("ignora el sufijo de señal del id, que la guía no publica", () => {
    // Las listas estilo iptv-org escriben `Canal3.gt@SD`.
    const entrada = getEpgEntry(guia, "Canal3.gt@SD", "", DURANTE_NOTICIERO);
    expect(entrada?.current?.title).toBe("Noticiero");
  });

  it("cae al nombre cuando no hay tvg-id, que es lo habitual", () => {
    const entrada = getEpgEntry(guia, "", "Canal 3", DURANTE_NOTICIERO);
    expect(entrada?.current?.title).toBe("Noticiero");
  });

  it("empareja aunque el nombre traiga sufijo de calidad o paréntesis", () => {
    expect(getEpgEntry(guia, "", "Canal 7 HD", Date.UTC(2026, 7, 21, 18, 30))?.current?.title)
      .toBe("Moralejas");
    expect(getEpgEntry(guia, "", "Canal 3 (Guatemala)", DURANTE_NOTICIERO)?.current?.title)
      .toBe("Noticiero");
  });

  it("devuelve null cuando el canal no está en la guía", () => {
    expect(getEpgEntry(guia, "NoExiste", "Tampoco", DURANTE_NOTICIERO)).toBeNull();
  });

  it("da solo `next` cuando aún no ha empezado nada", () => {
    const antes = Date.UTC(2026, 7, 21, 12, 0);
    const entrada = getEpgEntry(guia, "Canal3.gt", "", antes);
    expect(entrada?.current).toBeNull();
    expect(entrada?.next?.title).toBe("Noticiero");
  });

  it("devuelve null cuando ya terminó todo", () => {
    const despues = Date.UTC(2027, 0, 1);
    expect(getEpgEntry(guia, "Canal3.gt", "", despues)).toBeNull();
  });
});

/** Como la de open-epg: los ids son el nombre con el país detrás. */
const GUIA_POR_PAIS = parseXmltv(`<tv>
  <channel id="Canal 7 - Televisiete.gt"><display-name>Canal 7 - Televisiete.gt</display-name></channel>
  <channel id="Guatevisi&#243;n.gt"><display-name>Guatevisi&#243;n.gt</display-name></channel>
  <programme channel="Canal 7 - Televisiete.gt" start="20261112180000 -0600" stop="20261112190000 -0600"><title>Tierra amarga</title></programme>
  <programme channel="Guatevisi&#243;n.gt" start="20261112180000 -0600" stop="20261112190000 -0600"><title>Alter natura</title></programme>
</tv>`);
const A_LAS_SEIS_Y_MEDIA = Date.UTC(2026, 10, 13, 0, 30);

describe("guías por país", () => {
  it("limpia lo que las guías cuelgan del nombre", () => {
    expect(nombresLimpios("Canal 7 - Televisiete.gt")).toEqual(["Canal 7 - Televisiete", "Canal 7"]);
    expect(nombresLimpios("Canal.Azteca.Uno.mx")).toEqual(["Canal Azteca Uno"]);
  });

  it("empareja el canal de Guatemala aunque el id no se parezca al tvg-id", () => {
    expect(getEpgEntry(GUIA_POR_PAIS, "Canal7.gt@SD", "Canal 7", A_LAS_SEIS_Y_MEDIA)?.current?.title).toBe("Tierra amarga");
    // Sin tvg-id, el país sale del nombre (`paisDeCanal`), y la tilde no estorba.
    expect(getEpgEntry(GUIA_POR_PAIS, "", "Guatevision", A_LAS_SEIS_Y_MEDIA)?.current?.title).toBe("Alter natura");
  });

  it("no le da a un «Canal 7» de otro país la programación del de aquí", () => {
    expect(getEpgEntry(GUIA_POR_PAIS, "Canal7.ar@SD", "Canal 7", A_LAS_SEIS_Y_MEDIA)).toBeNull();
    expect(getEpgEntry(GUIA_POR_PAIS, "Canal7Jujuy.ar@SD", "Canal 7 Jujuy", A_LAS_SEIS_Y_MEDIA)).toBeNull();
  });

  it("junta guías y, si dos traen el mismo canal, manda la primera", () => {
    expect(combinarGuias([])).toBeNull();
    const juntas = combinarGuias([guia, GUIA_POR_PAIS])!;
    expect(getEpgEntry(juntas, "Canal3.gt", "Canal 3", DURANTE_NOTICIERO)?.current?.title).toBe("Noticiero");
    expect(getEpgEntry(juntas, "Canal7.gt@SD", "Canal 7", A_LAS_SEIS_Y_MEDIA)?.current?.title).toBe("Tierra amarga");
    const otra = parseXmltv(`<tv><channel id="Canal3.gt"><display-name>Canal 3</display-name></channel>
      <programme channel="Canal3.gt" start="20260821180000 -0600" stop="20260821190000 -0600"><title>Otro</title></programme></tv>`);
    expect(getEpgEntry(combinarGuias([guia, otra])!, "Canal3.gt", "", DURANTE_NOTICIERO)?.current?.title).toBe("Noticiero");
  });
});

describe("fetchGuias", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const xml = (canal: string) => `<tv><channel id="${canal}"><display-name>${canal}</display-name></channel>
    <programme channel="${canal}" start="20260821180000" stop="20260821190000"><title>De ${canal}</title></programme></tv>`;
  /** Lo que contesta cada dirección; las demás, un 404. */
  function red(respuestas: Record<string, string>) {
    const salida = vi.fn(async (url: string) =>
      respuestas[url] ? new Response(respuestas[url]) : new Response("", { status: 404 }),
    );
    vi.stubGlobal("fetch", salida);
    return () => salida.mock.calls.map(([url]) => url);
  }
  const nuestra = (url: string) => ({ url, deLaLista: false });
  const respaldo = (url: string) => ({ url, deLaLista: false, respaldo: true as const });

  it("el respaldo solo se pide si la nuestra no contesta", async () => {
    const pedidas = red({ "https://a.example/1": xml("uno"), "https://a.example/r1": xml("dos") });
    const guia = await fetchGuias([nuestra("https://a.example/1"), respaldo("https://a.example/r1")]);
    expect(guia?.programmesByChannel.has("uno")).toBe(true);
    expect(pedidas()).toEqual(["https://a.example/1"]);

    const sinNuestra = await fetchGuias([
      nuestra("https://a.example/caida"),
      { url: "https://a.example/1", deLaLista: true },
      respaldo("https://a.example/r1"),
    ]);
    expect([...sinNuestra!.programmesByChannel.keys()]).toEqual(["uno", "dos"]);
  });

  it("la guía de la lista no puede mandarnos a la red interna", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const pedidas = red({});
    const internas = [
      "https://localhost/x", "https://localhost./x", "https://router/x", "https://nas.local/x", "https://metadata.google.internal/x",
      "https://127.0.0.1/x", "https://2130706433/x", "https://0x7f.1/x", "https://10.0.0.1/x", "https://169.254.169.254/x",
      "https://[::1]/x", "https://[::]/x", "https://[::ffff:10.0.0.1]/x", "https://[fd00::1]/x",
      "http://guia.example/x", "ftp://guia.example/x", "nada",
    ];
    for (const url of internas) expect(await fetchGuias([{ url, deLaLista: true }]), url).toBeNull();
    expect(pedidas()).toEqual([]);
  });

  it("sigue una redirección normal, y para en la que apunta dentro o da vueltas", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const saltos: Record<string, string> = {
      "https://c.example/buena": "/final",
      "https://c.example/dentro": "https://169.254.169.254/latest/meta-data/",
      "https://c.example/vueltas": "https://c.example/vueltas",
    };
    const salida = vi.fn(async (url: string, opciones: RequestInit) => {
      expect(opciones.redirect).toBe("manual");
      return saltos[url]
        ? new Response(null, { status: 302, headers: { Location: saltos[url] } })
        : new Response(xml("uno"));
    });
    vi.stubGlobal("fetch", salida);
    const deLaLista = (url: string) => fetchGuias([{ url, deLaLista: true }]);
    expect((await deLaLista("https://c.example/buena"))?.programmesByChannel.has("uno")).toBe(true);
    expect(await deLaLista("https://c.example/dentro")).toBeNull();
    expect(salida.mock.calls.some(([url]) => url.includes("169.254"))).toBe(false);
    expect(await deLaLista("https://c.example/vueltas")).toBeNull();
    expect(salida.mock.calls.filter(([url]) => url.endsWith("vueltas"))).toHaveLength(4);
  });

  it("da el mismo objeto mientras nada cambie, también si entremedias se pide solo la nuestra", async () => {
    red({ "https://b.example/1": xml("uno"), "https://b.example/2": xml("dos") });
    const fuentes = [nuestra("https://b.example/1"), { url: "https://b.example/2", deLaLista: true }];
    const primera = await fetchGuias(fuentes);
    await fetchGuias(fuentes.slice(0, 1));
    expect(await fetchGuias(fuentes)).toBe(primera);
  });
});
