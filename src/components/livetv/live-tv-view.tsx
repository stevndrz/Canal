"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Channel } from "@/lib/types";
import { QUE_SE_PINTA } from "@/lib/canales-empaquetados";
import { publicConfig } from "@/lib/config";
import { esRegion, type Region } from "@/lib/origenes";
import { TEMAS_CON_CHIP, temaDeClave } from "@/lib/temas";
import {
  filasDeCanales,
  indexarCanales,
  normalizarCasa,
  type Filtro,
} from "@/lib/secciones-canales";
import { esTeclaAtras } from "@/hooks/use-spatial-nav";
import { useInstante } from "@/hooks/use-reloj";
import { BarraFiltros } from "./barra-filtros";
import { ListaSecciones, type PeticionDeFoco } from "./lista-secciones";
import { ParrillaEpg } from "./parrilla-epg";
import { PanelCanal } from "./panel-canal";

interface LiveTvViewProps {
  /** Recuentos de la lista completa aunque `visible` sea aún el recorte. Ver `recuentosDe`. */
  recuentos: Map<string, number>;
  totalCanales: number;
  deLaCasa: Channel[];
  idsCaidos: Set<number>;
  /** Todos los canales, con los caídos al final. Ver `dashboard.tsx`. */
  visible: Channel[];
  tuned: Channel | null;
  favorites: Set<number>;
  /** Los vistos hace poco, ya resueltos a `Channel`. */
  recents: Channel[];
  onSelect: (channel: Channel) => void;
  onTune: (channel: Channel) => void;
  onToggleFavorite: (id: number) => void;
  sinHueco?: boolean;
}

/** Cuánto tiene que traer guía para que la parrilla merezca la pena. */
const MINIMO_CON_GUIA = 0.25;

/** En la tele caben menos filas por pantalla: seis por sección en vez de ocho. */
const POR_SECCION_TV = 6;

/**
 * Canales por secciones, de lo mío a lo lejano. Tema y búsqueda son estado de esta
 * pantalla: cuando eran del shell, filtraban Buscar y el zapeo de toda la app.
 */
export function LiveTvView({
  recuentos,
  totalCanales,
  deLaCasa,
  idsCaidos,
  visible,
  tuned,
  favorites,
  recents,
  onSelect,
  onTune,
  onToggleFavorite,
  sinHueco,
}: LiveTvViewProps) {
  const [filtro, setFiltro] = useState<Filtro>("todo");
  const [masAbierto, setMasAbierto] = useState(false);
  const [abierta, setAbierta] = useState<Region | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [modo, setModo] = useState<"lista" | "parrilla">("lista");
  const [enfocar, setEnfocar] = useState<PeticionDeFoco | null>(null);
  const instante = useInstante();
  /** Para las barras de «lo que dan ahora»: basta el minuto, y vale 0 hasta montar. */
  const minuto = Math.floor(instante / 60_000);

  /**
   * Llegar con una sección elegida (`?seccion=` o `&tema=`). Se lee una vez y se limpia:
   * `dashboard.tsx` solo cambia de vista cuando `?vista=` cambia.
   */
  const parametros = useSearchParams();
  const [llegada] = useState(() => ({
    seccion: parametros.get("seccion"),
    tema: parametros.get("tema"),
  }));
  useEffect(() => {
    const { seccion, tema } = llegada;
    // Una sola vez, al llegar desde «Ver los N» de Inicio: aplica la sección o
    // el tema pedidos en la URL y la limpia (ver arriba).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (seccion && esRegion(seccion)) setAbierta(seccion);
    const temaPedido = tema ? temaDeClave(tema) : null;
    if (temaPedido) setFiltro(temaPedido);
    if (parametros.has("vista") || parametros.has("seccion") || parametros.has("tema")) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    if (seccion || temaPedido) {
      // Se viene a ver esa sección, no el vídeo de arriba.
      document.querySelector(".livetv-cabecera")?.scrollIntoView({ block: "start" });
    }
    // Solo al montar: es la llegada, no un estado que haya que seguir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Seis por sección en la tele: siete filas de 96 px caben en 1080. */
  const [porSeccion, setPorSeccion] = useState(QUE_SE_PINTA.porSeccion);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- `<html>` solo se lee en el navegador
    if (document.documentElement.dataset.pantalla === "tv") setPorSeccion(POR_SECCION_TV);
  }, []);

  const casa = useMemo(() => normalizarCasa(publicConfig.canalesDeCasa), []);

  /** Lo caro, una vez por lista y no por tecla: región, orden y texto ya normalizado. */
  const indice = useMemo(() => indexarCanales(visible, casa), [visible, casa]);

  const favoritos = useMemo(
    () => visible.filter((canal) => favorites.has(canal.id)),
    [visible, favorites],
  );

  const filas = useMemo(
    () =>
      filasDeCanales({
        indice,
        filtro,
        abierta,
        busqueda,
        deLaCasa,
        favoritos,
        recientes: recents,
        caidos: idsCaidos,
        porSeccion,
        recuentos,
      }),
    [indice, filtro, abierta, busqueda, deLaCasa, favoritos, recents, idsCaidos, porSeccion, recuentos],
  );

  /** Los canales que se ven ahora, sin repetir: lo que mira la parrilla. */
  const canalesALaVista = useMemo(() => {
    const vistos = new Set<number>();
    const lista: Channel[] = [];
    for (const fila of filas) {
      if (fila.tipo !== "canal" || vistos.has(fila.canal.id)) continue;
      vistos.add(fila.canal.id);
      lista.push(fila.canal);
    }
    return lista;
  }, [filas]);

  /** La parrilla solo si hay algo que poner: la guía por defecto casa con un solo canal. */
  const ofrecerParrilla = useMemo(() => {
    if (canalesALaVista.length === 0) return false;
    const conGuia = canalesALaVista.filter((canal) => canal.currentProgram).length;
    return conGuia / canalesALaVista.length >= MINIMO_CON_GUIA;
  }, [canalesALaVista]);
  const enParrilla = modo === "parrilla" && ofrecerParrilla;

  const [seleccionado, setSeleccionado] = useState<number | null>(null);
  const enfocarFila = useCallback((canal: Channel) => setSeleccionado(canal.id), []);
  const alternarFavorito = useCallback(
    (canal: Channel) => onToggleFavorite(canal.id),
    [onToggleFavorite],
  );

  /**
   * Elegir pone el canal sin pantalla completa. Con mando no se sube: la fila enfocada
   * se desmontaría y el foco caería en `<body>`.
   */
  const sintonizar = useCallback(
    (canal: Channel) => {
      onSelect(canal);
      if (document.documentElement.dataset.input !== "dpad") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [onSelect],
  );

  const cambiarFiltro = useCallback((siguiente: Filtro) => {
    setFiltro(siguiente);
    setSeleccionado(null);
  }, []);

  const alternarMas = useCallback(() => {
    // Al plegar «Más» con uno de sus temas elegido, se vuelve a Todo: un
    // filtro puesto sin su chip a la vista es un filtro invisible.
    if (masAbierto && !TEMAS_VISIBLES.has(filtro)) setFiltro("todo");
    setMasAbierto(!masAbierto);
  }, [masAbierto, filtro]);

  const abrir = useCallback((region: Region) => {
    setAbierta(region);
    setEnfocar({ clave: `volver:${region}`, vez: Date.now() });
  }, []);

  const volver = useCallback(() => {
    if (abierta) setEnfocar({ clave: `ver:${abierta}`, vez: Date.now() });
    setAbierta(null);
  }, [abierta]);

  /** Atrás cierra la sección abierta antes que el shell; en captura, como la guía del reproductor. */
  useEffect(() => {
    if (!abierta) return undefined;
    const alPulsar = (evento: KeyboardEvent) => {
      if (!esTeclaAtras(evento)) return;
      const objetivo = evento.target as HTMLElement | null;
      if (objetivo?.tagName === "INPUT" && evento.key !== "Escape") return;
      evento.preventDefault();
      evento.stopPropagation();
      volver();
    };
    window.addEventListener("keydown", alPulsar, true);
    return () => window.removeEventListener("keydown", alPulsar, true);
  }, [abierta, volver]);

  /** Volver a «Ver los N» o a la fila de la sección plegada (`plegada:`). */
  const peticion = useMemo<PeticionDeFoco | null>(() => {
    if (!enfocar) return null;
    if (!enfocar.clave.startsWith("ver:")) return enfocar;
    const region = enfocar.clave.slice(4);
    const existe = filas.some((fila) => fila.clave === enfocar.clave);
    return existe ? enfocar : { clave: `plegada:${region}`, vez: enfocar.vez };
  }, [enfocar, filas]);

  /** En la tele, la lupa lleva a Buscar: allí hay un teclado que se maneja con el mando. */
  const buscarEnTv = useCallback(() => {
    window.history.replaceState(null, "", `${window.location.pathname}?vista=buscar`);
  }, []);

  const canal =
    (seleccionado !== null ? visible.find((item) => item.id === seleccionado) : null) ??
    tuned ??
    visible[0] ??
    null;

  return (
    <div className={`screen livetv-shell ${sinHueco ? "sin-hueco" : ""}`}>
      <BarraFiltros
        total={Math.max(totalCanales, visible.length)}
        filtro={filtro}
        onFiltro={cambiarFiltro}
        masAbierto={masAbierto}
        onMas={alternarMas}
        busqueda={busqueda}
        onBusqueda={setBusqueda}
        onBuscarEnTv={buscarEnTv}
        ofrecerParrilla={ofrecerParrilla}
        modo={enParrilla ? "parrilla" : "lista"}
        onModo={setModo}
      />

      <div className="livetv-columns">
        {/* `data-nav-entrada`: con el mando, entrar a Canales lleva el foco a
            la primera fila y no a la marca de la barra (`use-spatial-nav`). */}
        <main className="livetv-list" aria-label="Lista de canales" data-nav-entrada="">
          {enParrilla ? (
            <ParrillaEpg
              canales={canalesALaVista}
              sintonizado={tuned}
              onSelect={sintonizar}
              ahora={instante}
            />
          ) : (
            <ListaSecciones
              filas={filas}
              favoritos={favorites}
              caidos={idsCaidos}
              sonandoId={tuned?.id ?? null}
              minuto={minuto}
              enfocar={peticion}
              onFocusCanal={enfocarFila}
              onPlay={sintonizar}
              onToggleFavorite={alternarFavorito}
              onAbrir={abrir}
              onVolver={volver}
            />
          )}
        </main>

        <PanelCanal
          canal={canal}
          sonando={canal !== null && canal.id === tuned?.id}
          esFavorito={canal ? favorites.has(canal.id) : false}
          minuto={minuto}
          onSelect={sintonizar}
          onTune={onTune}
          onToggleFavorite={onToggleFavorite}
        />
      </div>
    </div>
  );
}

/** Los filtros que tienen chip propio siempre a la vista. */
const TEMAS_VISIBLES = new Set<Filtro>(["mios", "todo", ...TEMAS_CON_CHIP]);
