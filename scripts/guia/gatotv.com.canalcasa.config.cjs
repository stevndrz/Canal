/**
 * El lector de GatoTV de iptv-org con la hora arreglada: lee como UTC-5 lo que la página da en
 * su `utcOffset` (-6 en Guatemala). `guia.yml` lo copia al clon de iptv-org/epg; CommonJS como los demás.
 */
const path = require("path");

const ESTE_MS = -5 * 60 * 60 * 1000;

/** El desfase que declara la página, en milisegundos, o `null` si no lo dice. */
function desfaseDeLaPagina(contenido) {
  const match = /utcOffset:\s*(-?\d+(?:\.\d+)?)/.exec(String(contenido ?? ""));
  return match ? Number(match[1]) * 60 * 60 * 1000 : null;
}

/** Leído a -5 y emitido a -6: una hora más tarde en UTC. Sin dato en la página no se toca. */
function correccionMs(contenido) {
  const desfase = desfaseDeLaPagina(contenido);
  return desfase === null ? 0 : ESTE_MS - desfase;
}

function cargarBase() {
  return require(path.join(__dirname, "..", "gatotv.com", "gatotv.com.config.js"));
}

function crear(base) {
  return {
    ...base,
    site: "gatotv.com.canalcasa",
    parser(contexto) {
      const programas = base.parser(contexto);
      const ms = correccionMs(contexto.content);
      if (!ms) return programas;
      return programas.map((p) => ({ ...p, start: p.start.add(ms, "millisecond"), stop: p.stop.add(ms, "millisecond") }));
    },
  };
}

// En las pruebas no hay clon de iptv-org al lado: se exportan solo las cuentas.
let modulo;
try {
  modulo = crear(cargarBase());
} catch {
  modulo = {};
}
modulo.desfaseDeLaPagina = desfaseDeLaPagina;
modulo.correccionMs = correccionMs;
modulo.crear = crear;
module.exports = modulo;
