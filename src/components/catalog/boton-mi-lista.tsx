"use client";

import { Check, Plus } from "lucide-react";
import { useWatchlist } from "@/hooks/use-watchlist";

/** El «＋» del héroe. De cliente porque «Mi lista» vive en este aparato. */
export function BotonMiLista({ clave, titulo }: { clave: string; titulo: string }) {
  const { ids, toggle } = useWatchlist();
  const enLista = ids.has(clave);
  const texto = enLista ? `Quitar «${titulo}» de mi lista` : `Añadir «${titulo}» a mi lista`;

  return (
    <button
      type="button"
      data-nav="button"
      className={`hero-icono ${enLista ? "is-activo" : ""}`}
      onClick={() => toggle(clave)}
      aria-pressed={enLista}
      aria-label={texto}
      title={enLista ? "En mi lista" : "Añadir a mi lista"}
    >
      {enLista ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
    </button>
  );
}
