import { Compass, House } from "lucide-react";
import { Boton, PantallaMensaje } from "@/components/ui";

/**
 * Nuestra 404: la de Next es un fogonazo blanco en una tele a oscuras.
 * `PantallaMensaje` le da foco y salida con el mando.
 */
export default function NoEncontrado() {
  return (
    <PantallaMensaje
      icono={<Compass />}
      titulo="Aquí no hay nada"
      texto="La página que buscabas no existe o cambió de sitio. Pulsa Atrás o vuelve al inicio."
      acciones={
        <Boton href="/" variante="primario" tamano="lg" icono={<House />}>
          Ir al inicio
        </Boton>
      }
    />
  );
}
