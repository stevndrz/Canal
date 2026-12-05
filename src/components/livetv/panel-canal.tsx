"use client";

import { useState } from "react";
import { Maximize, Play, Star, Tv } from "lucide-react";
import type { Channel } from "@/lib/types";
import { channelMark } from "@/lib/channels";
import { describirCanal } from "@/lib/describir-canal";
import { hora, porcentajeDelPrograma } from "@/lib/guia-epg";
import { nombreDePais, paisDe } from "@/lib/origenes";

/** Detalle de Canales, solo desde 1.024 px: más estrecho se pintaba al final de la lista. */
export function PanelCanal({
  canal,
  sonando,
  esFavorito,
  minuto,
  onSelect,
  onTune,
  onToggleFavorite,
}: {
  canal: Channel | null;
  /** Es el que ya está en el reproductor. */
  sonando: boolean;
  esFavorito: boolean;
  /** El minuto en curso, 0 antes de montar. Ver `EnEmision`. */
  minuto: number;
  /** Ponerlo en el reproductor, sin pantalla completa: lo mismo que la fila. */
  onSelect: (canal: Channel) => void;
  /** Pantalla completa, pedida a propósito con su propio botón. */
  onTune: (canal: Channel) => void;
  onToggleFavorite: (id: number) => void;
}) {
  /**
   * Logo con su propio estado de fallo, como `LogoCanal`, para caer al monograma.
   * `logoDeId` olvida el fallo al cambiar de canal.
   */
  const [logoDeId, setLogoDeId] = useState<number | null>(null);
  const [logoFalla, setLogoFalla] = useState(false);
  if (canal && logoDeId !== canal.id) {
    setLogoDeId(canal.id);
    setLogoFalla(false);
  }

  if (!canal) {
    return (
      <aside className="livetv-detail" aria-label="Detalle del canal">
        <div className="livetv-detail-empty-state">
          <Tv size={44} />
          <p>Elige un canal para ver su información.</p>
        </div>
      </aside>
    );
  }

  return (
    <aside className="livetv-detail" aria-label="Detalle del canal">
      <div className="livetv-detail-art">
        {canal.logoUrl && !logoFalla ? (
          // `<img>`: logos de cientos de dominios. `no-referrer`: algunos CDN bloquean un `Referer` ajeno.
          <img
            src={canal.logoUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setLogoFalla(true)}
          />
        ) : (
          <b className="livetv-row-mark">{channelMark(canal)}</b>
        )}
      </div>

      {/* El nombre primero y grande; el dato debajo. Al revés —«102 ·
          Guatemala» encima y el nombre al mismo tamaño— la jerarquía decía
          que lo importante era el número. */}
      <h2 className="livetv-detail-nombre">{canal.name}</h2>
      <p className="livetv-detail-group">
        {[canal.number, nombreDePais(paisDe(canal)), canal.category].filter(Boolean).join(" · ")}
      </p>

      {canal.currentProgram ? <EnEmision canal={canal} minuto={minuto} /> : <AcercaDelCanal canal={canal} />}

      {canal.nextProgram && (
        <div className="livetv-program is-next">
          <div className="livetv-program-head">
            <span>DESPUÉS</span>
            {minuto > 0 && canal.nextStart && <em>{hora(canal.nextStart)}</em>}
          </div>
          <strong>{canal.nextProgram}</strong>
        </div>
      )}

      <div className="livetv-detail-actions">
        {/* «Ver ahora» hace lo mismo que tocar la fila —misma acción, mismo
            efecto—: lo pone arriba. Antes saltaba a pantalla completa por su
            cuenta. Con el canal ya sonando, el botón ofrece eso, y lo dice. */}
        {sonando ? (
          <button type="button" data-nav="button" className="primary" onClick={() => onTune(canal)}>
            <Maximize aria-hidden="true" /> Pantalla completa
          </button>
        ) : (
          <button type="button" data-nav="button" className="primary" onClick={() => onSelect(canal)}>
            <Play aria-hidden="true" fill="currentColor" /> Ver ahora
          </button>
        )}
        <button
          type="button"
          data-nav="button"
          className={esFavorito ? "secondary is-active" : "secondary"}
          aria-pressed={esFavorito}
          onClick={() => onToggleFavorite(canal.id)}
        >
          <Star aria-hidden="true" fill={esFavorito ? "currentColor" : "none"} />
          {esFavorito ? "En Mis canales" : "A Mis canales"}
        </button>
      </div>
    </aside>
  );
}

function EnEmision({ canal, minuto }: { canal: Channel; minuto: number }) {
  // Barra y horas solo tras montar: el servidor no sabe la hora de quien mira y rompía la hidratación.
  const progreso = porcentajeDelPrograma(canal.currentStart, canal.currentEnd, minuto * 60_000);

  return (
    <div className="livetv-program">
      <div className="livetv-program-head">
        <span>AHORA</span>
        {minuto > 0 && canal.currentStart && (
          <em>
            {hora(canal.currentStart)} – {hora(canal.currentEnd)}
          </em>
        )}
      </div>
      <strong>{canal.currentProgram}</strong>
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
    </div>
  );
}

/** Sin guía, lo que se sabe del canal, derivado en el cliente. Sin aviso: saldría en casi todos. */
function AcercaDelCanal({ canal }: { canal: Channel }) {
  const { descripcion, datos } = describirCanal(canal);

  return (
    <div className="livetv-acerca">
      <p className="livetv-acerca-texto">{descripcion}</p>

      {datos.length > 0 && (
        <dl className="livetv-acerca-datos">
          {datos.map(({ termino, valor }) => (
            <div key={termino}>
              <dt>{termino}</dt>
              <dd>{valor}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
