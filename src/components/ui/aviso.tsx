import type { HTMLAttributes, ReactNode } from "react";
import { CircleCheck, Info, OctagonAlert, TriangleAlert, X } from "lucide-react";
import { Boton, BotonIcono } from "./boton";
import { unir } from "./clases";

/**
 * Mensaje dentro de la página. El color nunca va solo, cada tono lleva icono (daltonismo),
 * y el texto va en `--tinta-1` para no perder contraste.
 */

export type TonoAviso = "info" | "exito" | "aviso" | "peligro";

const ICONO: Record<TonoAviso, ReactNode> = {
  info: <Info />,
  exito: <CircleCheck />,
  aviso: <TriangleAlert />,
  peligro: <OctagonAlert />,
};

type AccionAviso =
  | { texto: string; onClick: () => void; href?: undefined }
  | { texto: string; href: string; onClick?: undefined };

type AvisoProps = Omit<HTMLAttributes<HTMLDivElement>, "title"> & {
  tono?: TonoAviso;
  titulo?: ReactNode;
  children?: ReactNode;
  /** Un botón dentro del aviso: «Reintentar», «Deshacer», «Ver cómo». */
  accion?: AccionAviso;
  /** Si se pasa, sale un aspa para cerrarlo. */
  onCerrar?: () => void;
};

export function Aviso({ tono = "info", titulo, children, accion, onCerrar, className, ...resto }: AvisoProps) {
  return (
    <div
      role={tono === "peligro" ? "alert" : "status"}
      {...resto}
      className={unir("ui-aviso", className)}
      data-tono={tono}
    >
      <span className="ui-aviso-icono" aria-hidden="true">
        {ICONO[tono]}
      </span>
      <div className="ui-aviso-cuerpo">
        {titulo && <p className="ui-aviso-titulo">{titulo}</p>}
        {children && <div className="ui-aviso-texto">{children}</div>}
      </div>
      {(accion || onCerrar) && (
        <div className="ui-aviso-acciones">
          {accion &&
            (accion.href !== undefined ? (
              <Boton href={accion.href} variante="secundario" tamano="sm">
                {accion.texto}
              </Boton>
            ) : (
              <Boton variante="secundario" tamano="sm" onClick={accion.onClick}>
                {accion.texto}
              </Boton>
            ))}
          {onCerrar && (
            <BotonIcono variante="fantasma" tamano="sm" aria-label="Cerrar aviso" icono={<X />} onClick={onCerrar} />
          )}
        </div>
      )}
    </div>
  );
}
