/**
 * Los primeros `tope` bytes de una respuesta; `entero` dice si no había más. El resto ni se
 * descarga: `content-length` puede faltar o mentir, y medirla ya leída no protege la memoria.
 */
export async function leerConTope(
  respuesta: Response,
  tope: number,
): Promise<{ bytes: Buffer; entero: boolean }> {
  const trozos: Uint8Array[] = [];
  let total = 0;
  const lector = respuesta.body?.getReader();
  while (lector) {
    const { done, value } = await lector.read();
    if (done) break;
    trozos.push(value);
    total += value.byteLength;
    if (total > tope) {
      await lector.cancel().catch(() => {});
      break;
    }
  }
  return { bytes: Buffer.concat(trozos).subarray(0, tope), entero: total <= tope };
}
