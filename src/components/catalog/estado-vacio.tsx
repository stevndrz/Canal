import Link from "next/link";
import type { LucideIcon } from "lucide-react";

/** «Aquí no hay nada», con el mismo aspecto en toda la app. */
export function EstadoVacio({
  Icono,
  titulo,
  detalle,
  accion,
}: {
  Icono: LucideIcon;
  titulo: string;
  detalle?: string;
  accion?: { href: string; texto: string };
}) {
  return (
    <div className="estado-vacio">
      <Icono aria-hidden="true" />
      <p className="estado-vacio-titulo">{titulo}</p>
      {detalle && <p className="estado-vacio-detalle">{detalle}</p>}
      {accion && (
        <Link href={accion.href} className="secondary" data-nav="button">
          {accion.texto}
        </Link>
      )}
    </div>
  );
}
