import type { HTMLAttributes, ReactNode } from "react";
import { unir } from "./clases";

/**
 * `--margen` a los lados a todos los anchos, y el ancho máximo por dentro:
 * completo (rieles), medio (1.100 px) o lectura (880 px).
 */

type ContenedorVistaProps = HTMLAttributes<HTMLDivElement> & {
  ancho?: "completo" | "medio" | "lectura";
  children?: ReactNode;
};

export function ContenedorVista({ ancho = "completo", className, children, ...resto }: ContenedorVistaProps) {
  return (
    <div {...resto} className={unir("ui-contenedor", className)} data-ancho={ancho}>
      {children}
    </div>
  );
}
