/** Tras el primer fotograma. Los waiting repetidos no deben aplazar el límite. */
export function vigilarCorte(recuperar: () => void) {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  return {
    esperar() {
      if (reloj !== undefined) return;
      reloj = setTimeout(() => {
        reloj = undefined;
        recuperar();
      }, 20_000);
    },
    cancelar() {
      clearTimeout(reloj);
      reloj = undefined;
    },
  };
}
