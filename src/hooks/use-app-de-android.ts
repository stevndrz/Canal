import { useSyncExternalStore } from "react";
import { enLaAppDeAndroid } from "@/lib/salir-de-la-app";

const sinSuscripcion = () => () => {};

/**
 * Si la página corre dentro de la cáscara de Android, donde Atrás llega siempre
 * (`MainActivity.alPulsarAtras`). En el servidor y al hidratar, `false`.
 */
export function useAppDeAndroid(): boolean {
  return useSyncExternalStore(sinSuscripcion, enLaAppDeAndroid, () => false);
}
