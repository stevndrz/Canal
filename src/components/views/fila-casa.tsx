"use client";

import type { CSSProperties } from "react";
import type { Channel } from "@/lib/types";
import { channelMark } from "@/lib/channels";
import { hora, queDanAhora } from "@/lib/guia-epg";
import { useInstante } from "@/hooks/use-reloj";

/**
 * Los canales de la casa: no es un riel (siempre los mismos, pocos), así que van centrados
 * y grandes, con el número que se dice en voz alta. Ver `publicConfig.canalesDeCasa`.
 */
export function FilaCasa({
  canales,
  tunedId,
  onSelect,
}: {
  canales: Channel[];
  tunedId: number | null;
  onSelect: (canal: Channel) => void;
}) {
  // Sin ninguno, la sección no existe. El hook va antes del `return` por el orden de los hooks.
  const ahora = useInstante();
  if (canales.length === 0) return null;

  return (
    <section className="casa" aria-label="Canales de la casa">
      <h3 className="casa-titulo">Casa</h3>

      {/* Cuántas son, para que en el teléfono quepan todas en una fila. */}
      <div className="casa-fila" style={{ "--casa-n": canales.length } as CSSProperties}>
        {canales.map((canal) => (
          <button
            key={canal.id}
            type="button"
            data-nav="button"
            className={`casa-boton ${canal.id === tunedId ? "is-active" : ""}`}
            aria-current={canal.id === tunedId ? "true" : undefined}
            onClick={() => onSelect(canal)}
          >
            <span className="casa-arte">
              {canal.logoUrl ? (
                /* `<img>`: los logos vienen de cientos de dominios IPTV. */
                <img src={canal.logoUrl} alt="" loading="eager" />
              ) : (
                <b className="casa-marca">{channelMark(canal)}</b>
              )}
            </span>

            <span className="casa-nombre">{canal.name}</span>
            <span className="casa-numero">{canal.number}</span>
            {/* Lo que dan, si la guía lo sabe: lo que se pregunta desde el
                sofá antes de cambiar. Nada si no se sabe; no se inventa. */}
            <QueDan canal={canal} ahora={ahora} />
          </button>
        ))}
      </div>
    </section>
  );
}

function QueDan({ canal, ahora }: { canal: Channel; ahora: number }) {
  const ahoraDan = queDanAhora(canal, ahora);
  if (!ahoraDan) return null;
  return (
    <span className="casa-programa" title={ahoraDan.titulo}>
      <span>{ahoraDan.titulo}</span>
      {ahoraDan.hasta && <span className="casa-hasta"> · hasta {hora(ahoraDan.hasta)}</span>}
    </span>
  );
}
