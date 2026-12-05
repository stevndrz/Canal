"use client";

import { useEffect, useState } from "react";

/**
 * La hora de casa, en un solo sitio. Cada 20 s: solo hay horas y minutos.
 * Empieza vacía: servidor y navegador están en husos distintos.
 */
export function useReloj(): string {
  const [hora, setHora] = useState("");

  useEffect(() => {
    const actualizar = () =>
      setHora(new Date().toLocaleTimeString("es-GT", { hour: "numeric", minute: "2-digit" }));

    actualizar();
    const temporizador = setInterval(actualizar, 20_000);
    return () => clearInterval(temporizador);
  }, []);

  return hora;
}

/** El mismo reloj en milisegundos, para la parrilla. Empieza en 0 = «todavía no se sabe». */
export function useInstante(): number {
  const [instante, setInstante] = useState(0);

  useEffect(() => {
    const actualizar = () => setInstante(Date.now());

    actualizar();
    const temporizador = setInterval(actualizar, 20_000);
    return () => clearInterval(temporizador);
  }, []);

  return instante;
}
