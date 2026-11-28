/**
 * Lo puro de la tarea programada (lo de Windows va en `tarea.mjs`). Tarea y no vigilante:
 * la mantiene Windows, y la biblioteca ya ignora lo modificado hace menos de dos minutos.
 */

export const NOMBRE_TAREA = "CanalCasa\\Sincronizar peliculas";
export const CADA_MINUTOS = 10;
export const ARCHIVO_ESTADO = "Estado de la sincronizacion.txt";

/** `wscript` con ventana 0: `node` abriría una consola cada diez minutos. En VBScript las comillas se doblan. */
export function guionOculto(node, guion) {
  const entre = (texto) => `""${texto}""`;
  return [
    "' Lanza la sincronizacion de CanalCasa sin abrir ninguna ventana.",
    "' Lo crea y lo borra «Sincronizar sola»; no hace falta tocarlo.",
    `CreateObject("WScript.Shell").Run "${entre(node)} ${entre(guion)} --automatico", 0, False`,
    "",
  ].join("\r\n");
}

/** Los argumentos de `schtasks` para crear (o pisar) la tarea. */
export function argumentosCrear(rutaVbs, cada = CADA_MINUTOS) {
  if (/"/.test(rutaVbs)) throw new Error("La ruta del lanzador no puede llevar comillas.");
  return ["/Create", "/TN", NOMBRE_TAREA, "/TR", `wscript.exe "${rutaVbs}"`, "/SC", "MINUTE", "/MO", String(cada), "/F"];
}

export const argumentosQuitar = () => ["/Delete", "/TN", NOMBRE_TAREA, "/F"];
export const argumentosConsultar = () => ["/Query", "/TN", NOMBRE_TAREA, "/FO", "LIST"];

/** Qué hizo la última vuelta y qué no por tener que preguntar; texto con saltos de Windows. */
export function textoDeEstado({ cuando, resultado, error }) {
  const lineas = [`Ultima sincronizacion automatica: ${cuando}`, ""];
  if (error) {
    lineas.push("NO SE PUDO SINCRONIZAR:", `  ${error}`, "", "Abre «Sincronizar peliculas.cmd» para ver el detalle.");
    return lineas.join("\r\n") + "\r\n";
  }
  const { subidas = [], pendientes = [], hechas = 0, fallidas = 0 } = resultado;
  if (subidas.length > 0) lineas.push("Subidas y ya disponibles en la app:", ...subidas.map((t) => `  + ${t}`), "");
  else if (hechas > 0) lineas.push(`Cambios aplicados: ${hechas} (titulos o subtitulos).`, "");
  else if (fallidas === 0 && pendientes.length === 0) lineas.push("Todo al dia: la nube es igual que esta carpeta.", "");
  if (fallidas > 0) lineas.push(`Con error: ${fallidas}. Abre «Sincronizar peliculas.cmd» para ver cual y por que.`, "");
  if (pendientes.length > 0) {
    lineas.push(
      "PENDIENTE DE TI (la sincronizacion automatica nunca borra nada):",
      ...pendientes.map((p) => `  ? ${p}`),
      "",
      "Para decidirlo, abre «Sincronizar peliculas.cmd»: te lo pregunta uno a uno.",
      "",
    );
  }
  return lineas.join("\r\n");
}
