"use client";

import { Star, Tv } from "lucide-react";
import { memo, useState } from "react";
import type { Channel } from "@/lib/types";
import { channelMark } from "@/lib/channels";
import { nombreDePais, paisDe } from "@/lib/origenes";
import { porcentajeDelPrograma } from "@/lib/guia-epg";

/**
 * Fila memoizada (son miles): los manejadores reciben el canal para que el padre los tenga
 * estables. Toda la fila es el botón y todas miden lo mismo: la ventana virtual depende de ello.
 */

/** Con su propio estado de fallo. `<img>`: los logos vienen de cientos de dominios. */
const LogoCanal = memo(function LogoCanal({ canal }: { canal: Channel }) {
  const [falla, setFalla] = useState(false);

  if (canal.logoUrl && !falla) {
    return (
      // `no-referrer`: algunos CDN devuelven una imagen rota si ven un `Referer` ajeno.
      <img
        src={canal.logoUrl}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFalla(true)}
      />
    );
  }
  if (canal.name) return <b className="livetv-row-mark">{channelMark(canal)}</b>;
  return <Tv size={20} aria-hidden="true" />;
});

/** «Honduras · Noticias» distingue los nombres repetidos entre países; en su sección, sin país. */
export function detalleDeCanal(canal: Channel, { sinPais = false }: { sinPais?: boolean } = {}) {
  const pais = sinPais ? "" : nombreDePais(paisDe(canal));
  return pais ? `${pais} · ${canal.category}` : canal.category;
}

/** La segunda línea: lo que dan ahora si hay guía; si no, el detalle; si cayó, eso. */
function LineaDeDetalle({
  canal,
  caido,
  sinPais,
  minuto,
}: {
  canal: Channel;
  caido: boolean;
  sinPais: boolean;
  minuto: number;
}) {
  if (caido) {
    return (
      <span className="livetv-row-detalle is-caido">
        <i className="livetv-caido">sin señal</i>
        <span>las últimas veces</span>
      </span>
    );
  }

  if (!canal.currentProgram) {
    return <span className="livetv-row-detalle">{detalleDeCanal(canal, { sinPais })}</span>;
  }

  // El minuto llega de la vista y vale 0 hasta montar: `Date.now()` aquí rompía la hidratación.
  const progreso = porcentajeDelPrograma(canal.currentStart, canal.currentEnd, minuto * 60_000);
  return (
    <span className="livetv-row-detalle is-programa">
      <span className="livetv-row-programa">{canal.currentProgram}</span>
      {progreso !== null && (
        <span
          className="livetv-progress"
          role="progressbar"
          aria-valuenow={Math.round(progreso)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${canal.currentProgram}, ${Math.round(progreso)}% emitido`}
        >
          <span style={{ width: `${progreso}%` }} />
        </span>
      )}
    </span>
  );
}

export const ChannelRow = memo(function ChannelRow({
  channel,
  clave,
  favorite,
  caido = false,
  sonando,
  sinPais = false,
  minuto,
  onFocus,
  onPlay,
  onToggleFavorite,
}: {
  channel: Channel;
  /** La de la fila en la lista (`data-fila`): un canal puede salir en dos secciones. */
  clave: string;
  favorite: boolean;
  /** Caído en este aparato: se apaga pero sigue pulsable, porque resucitan a menudo. */
  caido?: boolean;
  /** El que suena, con el punto y `aria-current`: el borde es del foco y no pueden confundirse. */
  sonando: boolean;
  /** Dentro de la sección de su país, no repetir el país en cada fila. */
  sinPais?: boolean;
  /** El minuto en curso (0 antes de montar), para la barra del programa. */
  minuto: number;
  onFocus: (channel: Channel) => void;
  onPlay: (channel: Channel) => void;
  onToggleFavorite: (channel: Channel) => void;
}) {
  return (
    <div
      className={`livetv-item livetv-row ${sonando ? "is-sonando" : ""} ${caido ? "is-caido" : ""}`}
      data-fila={clave}
      onMouseEnter={() => onFocus(channel)}
      onFocus={() => onFocus(channel)}
    >
      <button
        type="button"
        data-nav="row"
        className="livetv-row-main"
        onClick={() => onPlay(channel)}
        aria-current={sonando ? "true" : undefined}
      >
        {/* Sin `aria-label`: el lector lee lo mismo que se ve —número,
            nombre y detalle—, que es justo lo que distingue a un canal. */}
        <span className="livetv-row-numero">
          {sonando && (
            <span className="livetv-row-vivo">
              <span className="sr-only">Suena ahora, </span>
            </span>
          )}
          {channel.number}
        </span>

        <span className="livetv-row-logo" aria-hidden="true">
          <LogoCanal canal={channel} />
        </span>

        <span className="livetv-row-copy">
          <strong className="livetv-row-nombre">{channel.name}</strong>
          <LineaDeDetalle canal={channel} caido={caido} sinPais={sinPais} minuto={minuto} />
        </span>
      </button>

      <button
        type="button"
        data-nav="button"
        className={`livetv-row-star ${favorite ? "is-active" : ""}`}
        onClick={() => onToggleFavorite(channel)}
        aria-pressed={favorite}
        aria-label={
          favorite
            ? `Quitar ${channel.name} de Mis canales`
            : `Añadir ${channel.name} a Mis canales`
        }
      >
        <Star aria-hidden="true" fill={favorite ? "currentColor" : "none"} />
      </button>
    </div>
  );
});
