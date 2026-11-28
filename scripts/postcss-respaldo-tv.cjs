/**
 * Respaldo de `clamp()`/`min()`/`max()` (Chromium 79) para las teles de 2019: tras cada regla, la
 * misma con valores fijos en `@supports not (clamp)`. Copia previa no: Lightning CSS la fusiona.
 * Valor fijo de tele: el máximo de `clamp`, el tope fijo de `min` y el término de pantalla de `max`.
 */

const FUNCION = /(?<![\w-])(clamp|min|max)\(/i;
const DE_PANTALLA = /\d(vw|vh|vmin|vmax|%)/;
const SIN_CLAMP = "not (width: clamp(1px, 1px, 1px))";

/** Índice del paréntesis que cierra el que abre en `inicio`. */
function cierre(texto, inicio) {
  let nivel = 0;
  for (let i = inicio; i < texto.length; i += 1) {
    if (texto[i] === "(") nivel += 1;
    else if (texto[i] === ")") {
      nivel -= 1;
      if (nivel === 0) return i;
    }
  }
  return -1;
}

/** Separa por comas de primer nivel. */
function argumentos(texto) {
  const partes = [];
  let nivel = 0;
  let desde = 0;
  for (let i = 0; i < texto.length; i += 1) {
    if (texto[i] === "(") nivel += 1;
    else if (texto[i] === ")") nivel -= 1;
    else if (texto[i] === "," && nivel === 0) {
      partes.push(texto.slice(desde, i).trim());
      desde = i + 1;
    }
  }
  partes.push(texto.slice(desde).trim());
  return partes;
}

function elegir(nombre, args) {
  if (nombre === "clamp") return args[args.length - 1];
  if (nombre === "min") return args.find((a) => !DE_PANTALLA.test(a)) ?? args[args.length - 1];
  return args.find((a) => DE_PANTALLA.test(a)) ?? args[0];
}

/** El valor con cada `clamp/min/max` sustituido por un término fijo. */
function aproximar(valor) {
  let resultado = valor;
  for (let vueltas = 0; vueltas < 50; vueltas += 1) {
    const m = FUNCION.exec(resultado);
    if (!m) return resultado;
    const abre = m.index + m[0].length - 1;
    const cierra = cierre(resultado, abre);
    if (cierra < 0) return valor;
    const dentro = aproximar(resultado.slice(abre + 1, cierra));
    const elegido = elegir(m[1].toLowerCase(), argumentos(dentro));
    // Dentro de un `calc()` basta el término; suelto, también vale tal cual.
    resultado = resultado.slice(0, m.index) + elegido + resultado.slice(cierra + 1);
  }
  return resultado;
}

/* `:focus-visible` ya lo separa Lightning CSS; hacerlo aquí lo borraba para todos. */

/** @type {import('postcss').PluginCreator<void>} */
module.exports = () => ({
  postcssPlugin: "respaldo-tv",
  OnceExit(root, { AtRule, Rule }) {
    const variablesPorRegla = new Map();
    root.walkDecls((decl) => {
      if (!FUNCION.test(decl.value)) return;
      const fijo = aproximar(decl.value);
      if (fijo === decl.value || FUNCION.test(fijo)) return;
      const regla = decl.parent;
      if (!regla || regla.type !== "rule") return;
      // Ya dentro de un @supports de este plugin: no se repite.
      if (regla.parent && regla.parent.type === "atrule" && regla.parent.params === SIN_CLAMP) return;
      if (!variablesPorRegla.has(regla)) variablesPorRegla.set(regla, []);
      variablesPorRegla.get(regla).push({ prop: decl.prop, value: fijo, important: decl.important });
    });
    for (const [regla, variables] of variablesPorRegla) {
      const soporte = new AtRule({ name: "supports", params: SIN_CLAMP });
      const copia = new Rule({ selector: regla.selector });
      for (const v of variables) copia.append({ prop: v.prop, value: v.value, important: v.important });
      soporte.append(copia);
      regla.after(soporte);
    }
  },
});
module.exports.postcss = true;
module.exports.aproximar = aproximar;
