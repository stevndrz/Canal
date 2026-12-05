"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import type { Channel } from "@/lib/types";
import { channelMark } from "@/lib/channels";
import { hora } from "@/lib/guia-epg";
import {
  HORAS_VISIBLES,
  MARGEN_FRANJA_MS,
  columnasDeFranja,
  estaEnEmision,
  filaDeParrilla,
  inicioDeFranja,
  moverFranja,
  posicionEnFranja,
  type BloqueParrilla,
} from "@/lib/parrilla";

/**
 * Guía en rejilla. Solo se piden los canales que se ven; filas con `flex` y sin `gap`
 * (en webOS y Tizen vale cero). Todo lo pulsable lleva `data-nav`.
 */

/** Cuántos canales se piden de una vez. Cuadra con `MAX_CANALES` de la ruta. */
const POR_TANDA = 40;

/** Constante y no `[]` en línea: un literal nuevo por render anularía el `memo` de las filas. */
const SIN_PROGRAMAS: [number, number, string][] = [];

interface Respuesta {
  programas: [number, number, string][][];
  hayGuia: boolean;
}

export function ParrillaEpg({
  canales,
  sintonizado,
  onSelect,
  ahora,
}: {
  /** Los canales del filtro actual, ya ordenados por quien llama. */
  canales: Channel[];
  sintonizado: Channel | null;
  onSelect: (canal: Channel) => void;
  /** El reloj entra por argumento: el render no llama a `Date.now()`. */
  ahora: number;
}) {
  /** Atado a la lista pedida: si cambia, se empieza arriba sin un efecto que lo reponga. */
  const [tanda, setTanda] = useState<{ lista: Channel[]; cuantos: number }>({
    lista: canales,
    cuantos: POR_TANDA,
  });
  const cuantos = tanda.lista === canales ? tanda.cuantos : POR_TANDA;
  const [porCanal, setPorCanal] = useState<Map<string, [number, number, string][]>>(new Map());
  const [estado, setEstado] = useState<"cargando" | "listo" | "sin-guia" | "error">("cargando");

  /** `null` = sigue el reloj. Al moverse a mano deja de seguirlo, o cada tic la devolvería al presente. */
  const [desdeManual, setDesdeManual] = useState<number | null>(null);
  const desde = desdeManual ?? inicioDeFranja(ahora);
  const hasta = desde + HORAS_VISIBLES * 60 * 60 * 1000;
  const columnas = useMemo(() => columnasDeFranja(desde), [desde]);
  const siguiendoElReloj = desdeManual === null;

  const irAtras = useCallback(
    () => setDesdeManual(moverFranja(desde, -HORAS_VISIBLES, ahora)),
    [desde, ahora],
  );
  const irAdelante = useCallback(
    () => setDesdeManual(moverFranja(desde, HORAS_VISIBLES, ahora)),
    [desde, ahora],
  );
  const volverAhora = useCallback(() => setDesdeManual(null), []);
  const enLimiteAtras = desde <= ahora - MARGEN_FRANJA_MS;
  const enLimiteAdelante = desde >= ahora + MARGEN_FRANJA_MS;

  const enPantalla = useMemo(() => canales.slice(0, cuantos), [canales, cuantos]);

  /** Las filas reciben el minuto: con el instante se repintaban cuarenta filas tres veces por minuto. */
  const minuto = Math.floor(ahora / 60_000);

  useEffect(() => {
    const nombres = enPantalla.map((canal) => canal.name);
    if (nombres.length === 0) return;

    const corte = new AbortController();
    (async () => {
      try {
        const parametros = new URLSearchParams({
          // Separados por salto de línea y no por coma: hay canales con coma
          // en el nombre y partirlos por ahí los rompería.
          canales: nombres.join("\n"),
          desde: String(desde),
          horas: String(HORAS_VISIBLES),
        });
        const respuesta = await fetch(`/api/guia?${parametros}`, { signal: corte.signal });
        if (!respuesta.ok) throw new Error(String(respuesta.status));
        const datos = (await respuesta.json()) as Respuesta;

        setPorCanal(new Map(nombres.map((nombre, i) => [nombre, datos.programas[i] ?? []])));
        setEstado(datos.hayGuia ? "listo" : "sin-guia");
      } catch (error) {
        if ((error as Error)?.name === "AbortError") return;
        setEstado("error");
      }
    })();

    return () => corte.abort();
  }, [enPantalla, desde]);

  const verMas = useCallback(
    () => setTanda({ lista: canales, cuantos: cuantos + POR_TANDA }),
    [canales, cuantos],
  );

  if (estado === "error") {
    return (
      <div className="livetv-list-empty">
        <p>No se pudo cargar la guía. La lista de canales sigue funcionando.</p>
      </div>
    );
  }

  return (
    <div className="parrilla flex flex-col">
      {estado === "sin-guia" && (
        <p className="mb-3 rounded-lg bg-relleno px-3 py-2 text-sm text-muted" role="status">
          Esta lista no trae guía de programación, así que la parrilla sale vacía. Se puede
          configurar una con <code>EPG_URL</code>.
        </p>
      )}

      {/* Navegar la franja: el backend ya acepta cualquier `desde` dentro de
          ±7 días (`/api/guia`), esto solo mueve el parámetro. Sin `gap`, como
          el resto del archivo: margen en el botón de en medio. */}
      <div className="mb-2 flex items-center">
        <button
          type="button"
          data-nav="button"
          onClick={irAtras}
          disabled={enLimiteAtras}
          aria-label="Horas anteriores"
          className="rounded-full border border-borde p-1.5 text-muted transition-colors hover:text-tinta-1 disabled:opacity-30 disabled:hover:text-tinta-2"
        >
          <ChevronLeft size={16} />
        </button>
        <button
          type="button"
          data-nav="button"
          onClick={irAdelante}
          disabled={enLimiteAdelante}
          aria-label="Horas siguientes"
          className="ml-1 rounded-full border border-borde p-1.5 text-muted transition-colors hover:text-tinta-1 disabled:opacity-30 disabled:hover:text-tinta-2"
        >
          <ChevronRight size={16} />
        </button>
        <span className="ml-3 text-xs text-muted">
          {hora(desde)} – {hora(hasta)}
        </span>
        {!siguiendoElReloj && (
          <button
            type="button"
            data-nav="button"
            onClick={volverAhora}
            className="ml-3 rounded-full border border-borde px-3 py-1 text-xs text-muted transition-colors hover:text-tinta-1"
          >
            Ahora
          </button>
        )}
      </div>

      {/* Cabecera de horas. Sticky para que al bajar por los canales se siga
          sabiendo qué hora se está mirando. Fondo opaco y sin desenfoque: por
          debajo pasan filas, no vídeo, y en una tele el desenfoque cuesta
          fotogramas a cambio de nada. */}
      <div className="sticky top-0 z-20 flex items-end border-b border-hairline bg-fondo pb-1">
        <span className="w-[8.5rem] shrink-0 sm:w-44" aria-hidden="true" />
        <div className="relative flex flex-1">
          {columnas.map((instante) => (
            <span
              key={instante}
              className="shrink-0 border-l border-hairline pl-2 text-xs text-muted"
              style={{ width: `${100 / columnas.length}%` }}
            >
              {hora(instante)}
            </span>
          ))}

          {/* La línea del ahora: lo que de verdad convierte una tabla en una
              parrilla, porque dice de un vistazo por dónde va la emisión. */}
          {ahora >= desde && ahora < hasta && (
            <span
              className="pointer-events-none absolute bottom-0 top-0 z-10 w-px bg-accent"
              style={{ left: `${posicionEnFranja(ahora, desde, hasta)}%` }}
              aria-hidden="true"
            />
          )}
        </div>
      </div>

      <div className="flex flex-col">
        {estado === "cargando"
          ? // El canal ya se conoce y se pinta; solo la franja lleva brillo, para
            // distinguir «cargando» de «no hay guía».
            enPantalla.map((canal) => <FilaParrillaEsqueleto key={canal.id} canal={canal} />)
          : enPantalla.map((canal) => (
              <FilaParrilla
                key={canal.id}
                canal={canal}
                programas={porCanal.get(canal.name) ?? SIN_PROGRAMAS}
                desde={desde}
                hasta={hasta}
                minuto={minuto}
                activo={sintonizado?.id === canal.id}
                onSelect={onSelect}
              />
            ))}
      </div>

      {cuantos < canales.length && (
        <button type="button" data-nav="button" className="mt-3 self-center rounded-full border border-borde px-4 py-2 text-sm text-muted transition-colors hover:text-tinta-1" onClick={verMas}>
          Ver más canales ({(canales.length - cuantos).toLocaleString("es-GT")} restantes)
        </button>
      )}
    </div>
  );
}

const FilaParrilla = memo(function FilaParrilla({
  canal,
  programas,
  desde,
  hasta,
  minuto,
  activo,
  onSelect,
}: {
  canal: Channel;
  programas: [number, number, string][];
  desde: number;
  hasta: number;
  /** El reloj en minutos, no en milisegundos. Ver `minuto` en el padre. */
  minuto: number;
  activo: boolean;
  onSelect: (canal: Channel) => void;
}) {
  const ahora = minuto * 60_000;
  const bloques = useMemo(
    () =>
      filaDeParrilla(
        programas.map(([inicio, fin, titulo]) => ({ inicio, fin, titulo })),
        desde,
        hasta,
      ),
    [programas, desde, hasta],
  );

  return (
    <div
      className={`mt-1 flex h-16 items-stretch rounded-lg ${
        activo ? "bg-accent/10 ring-1 ring-accent/40" : ""
      }`}
    >
      {/* El canal, fijo a la izquierda. Es un botón: desde la parrilla también
          se sintoniza, que es para lo que se mira una guía. */}
      <button
        type="button"
        data-nav="tile"
        className="flex w-[8.5rem] shrink-0 items-center overflow-hidden rounded-lg px-2 text-left sm:w-44"
        onClick={() => onSelect(canal)}
        title={canal.name}
      >
        {canal.logoUrl ? (
          // `<img>`: los logos vienen de dominios arbitrarios (regla de `ARQUITECTURA.md`).
          <img src={canal.logoUrl} alt="" loading="lazy" className="mr-2 h-8 w-8 shrink-0 object-contain" />
        ) : (
          <b className="livetv-row-mark">{channelMark(canal)}</b>
        )}
        <span className="truncate text-sm font-semibold">{canal.name}</span>
      </button>

      <div className="flex flex-1 overflow-hidden">
        {bloques.map((bloque, i) => (
          <BloqueDePrograma
            key={`${bloque.inicio}-${i}`}
            bloque={bloque}
            enEmision={estaEnEmision(bloque, ahora)}
            onSelect={() => onSelect(canal)}
          />
        ))}
      </div>
    </div>
  );
});

/** Mientras llega la programación: logo y nombre de verdad, y solo la franja con brillo. */
function FilaParrillaEsqueleto({ canal }: { canal: Channel }) {
  return (
    <div className="mt-1 flex h-16 items-stretch rounded-lg" aria-hidden="true">
      <div className="flex w-[8.5rem] shrink-0 items-center overflow-hidden rounded-lg px-2 sm:w-44">
        {canal.logoUrl ? (
          <img
            src={canal.logoUrl}
            alt=""
            loading="lazy"
            className="mr-2 h-8 w-8 shrink-0 object-contain opacity-70"
          />
        ) : (
          <b className="livetv-row-mark">{channelMark(canal)}</b>
        )}
        <span className="truncate text-sm font-semibold text-muted">{canal.name}</span>
      </div>

      <div className="flex flex-1 items-center px-2">
        <div className="h-8 w-full animate-pulse rounded bg-relleno" />
      </div>
    </div>
  );
}

function BloqueDePrograma({
  bloque,
  enEmision,
  onSelect,
}: {
  bloque: BloqueParrilla;
  enEmision: boolean;
  onSelect: () => void;
}) {
  // Un hueco no es pulsable ni lleva `data-nav`: sería una parada del mando
  // que no hace nada, y en un televisor cada parada de más se nota.
  if (bloque.hueco) {
    return (
      <span
        className="h-full shrink-0 border-l border-hairline"
        style={{ width: `${bloque.ancho}%` }}
        aria-hidden="true"
      />
    );
  }

  return (
    <button
      type="button"
      data-nav="tile"
      className={`flex h-full shrink-0 flex-col justify-center overflow-hidden border-l px-2 text-left transition-colors ${
        enEmision ? "border-accent bg-accent/15 text-tinta-1" : "border-hairline text-muted hover:text-tinta-1"
      } ${bloque.cortadoAlInicio ? "border-l-0" : ""}`}
      style={{ width: `${bloque.ancho}%` }}
      onClick={onSelect}
      /* Título y hora reales en el tooltip: el bloque puede ser estrecho o empezar fuera de la franja. */
      title={`${bloque.titulo} · ${hora(bloque.inicio)}–${hora(bloque.fin)}`}
    >
      <span className="truncate text-sm">{bloque.titulo}</span>
      <span className="truncate text-xs text-muted">{hora(bloque.inicio)}</span>
    </button>
  );
}
