"use client";

import { useEffect, useState } from "react";
import { channelMark } from "@/lib/channels";
import { hora, porcentajeDelPrograma } from "@/lib/guia-epg";
import type { Channel } from "@/lib/types";
import type { StreamPlayerState } from "@/components/stream-player";

/**
 * Estado de la emisión sin inventar: sin un fotograma no se dice «EN VIVO». Lo usan los
 * dos reproductores, en el orden del aviso del vídeo para no contradecirlo.
 */
/** En qué está el reproductor, en una palabra. */
export type EstadoEmision = "vivo" | "pausa" | "sin-senal" | "sintonizando" | "buffering";

export function estadoDeEmision(state: StreamPlayerState): EstadoEmision {
  if (state.streamError) return "sin-senal";
  if (state.conectando && !state.needsUserGesture) return "sintonizando";
  if (!state.isPlaying) return "pausa";
  if (state.buffering) return "buffering";
  return state.alto ? "vivo" : "sintonizando";
}

/** Etiqueta corta en píldora, como el «LIVE» de Apple TV: se reconoce por la forma. */
const ETIQUETA: Record<EstadoEmision, string> = {
  vivo: "En vivo",
  sintonizando: "Conectando",
  buffering: "Cargando",
  pausa: "En pausa",
  "sin-senal": "Sin señal",
};

export function PildoraEstado({ estado }: { estado: EstadoEmision }) {
  return (
    <span className={`vivo-pildora is-${estado}`}>
      {/* El punto solo en directo: en pausa o sin señal sería un indicador
          encendido mintiendo. */}
      {estado === "vivo" && <span className="vivo-pildora-punto" aria-hidden="true" />}
      {ETIQUETA[estado]}
    </span>
  );
}

/** El rótulo del canal, igual en Inicio y a pantalla completa; el nombre es lo que más destaca. */
export function InfoVivo({
  channel,
  estado,
  talla,
}: {
  channel: Channel;
  estado: EstadoEmision;
  talla: "compacta" | "grande";
}) {
  return (
    <div className={`vivo-info is-${talla}`}>
      {/* `key`: un logo que falló no condena al del canal siguiente. */}
      <LogoCanal key={channel.id} channel={channel} />
      <div className="vivo-texto">
        <div className="vivo-linea">
          <PildoraEstado estado={estado} />
          <span className="vivo-meta">
            <span className="vivo-numero">{channel.number}</span>
            {channel.category && (
              <>
                <span aria-hidden="true"> · </span>
                {channel.category}
              </>
            )}
          </span>
        </div>
        <h2 className="vivo-nombre">{channel.name}</h2>
        {channel.currentProgram && <p className="vivo-programa">{channel.currentProgram}</p>}
      </div>
    </div>
  );
}

/** Logo con iniciales de respaldo; `className` lo reutiliza en grande en los avisos. */
export function LogoCanal({
  channel,
  className = "vivo-logo",
}: {
  channel: Channel;
  className?: string;
}) {
  const [fallo, setFallo] = useState(false);
  return (
    <span className={className} aria-hidden="true">
      {channel.logoUrl && !fallo ? (
        // `<img>` plano: los logos vienen de cientos de dominios y
        // `next/image` exige declararlos todos en `remotePatterns`.
        <img
          key={channel.logoUrl}
          src={channel.logoUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFallo(true)}
        />
      ) : (
        <b>{channelMark(channel)}</b>
      )}
    </span>
  );
}

/** Solo con guía: sin ella no hay principio ni final, y una barra llena se lee como «se acabó». */
export function BarraPrograma({ channel, activo }: { channel: Channel; activo: boolean }) {
  const ahora = useTicDeMinuto(activo);
  const progreso = porcentajeDelPrograma(channel.currentStart, channel.currentEnd, ahora);
  if (progreso === null) return null;

  return (
    <div className="vivo-barra">
      <span className="vivo-barra-hora">{hora(channel.currentStart)}</span>
      <div
        className="vivo-barra-riel"
        role="progressbar"
        aria-valuenow={Math.round(progreso)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${channel.currentProgram ?? "Programa"}: ${Math.round(progreso)}% emitido`}
      >
        <div className="vivo-barra-relleno" style={{ width: `${progreso}%` }} />
      </div>
      <span className="vivo-barra-hora">{hora(channel.currentEnd)}</span>
    </div>
  );
}

/** Solo mientras se mira y cada 30 s: un tic por segundo repintaba sin cambiar nada. */
function useTicDeMinuto(activo: boolean): number | undefined {
  const [ahora, setAhora] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (!activo) return;
    // La primera lectura aquí: mientras la barra estuvo escondida pudo pasar media hora.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAhora(Date.now());
    const id = setInterval(() => setAhora(Date.now()), 30_000);
    return () => clearInterval(id);
  }, [activo]);

  return ahora;
}
