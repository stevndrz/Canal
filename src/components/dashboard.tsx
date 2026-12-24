"use client";

import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import type { Channel, ViewId } from "@/lib/types";
import type { FilaDeTarjetas } from "@/components/catalog/catalog-row";
import { DEFAULT_PLAYBACK } from "@/lib/types";
import {
  ampliarTramo,
  buscarUltimo,
  cadenaDeZapeo,
  canalDeArranque,
  canalesDeCasa,
  canalesDelTramo,
  stepChannel,
  tramoDeCanal,
  type SeccionZapeo,
  type TramoZapeo,
  type UltimoCanal,
} from "@/lib/channels";
import { esperaParaLaLista } from "@/lib/arranque-lista";
import { haySalaReciente } from "@/lib/ver-juntos/recordar";
import { indexarCanales, normalizarCasa, unirMisCanales } from "@/lib/secciones-canales";
import { publicConfig } from "@/lib/config";
import {
  claveDeCanal,
  estaCaido,
  ordenarPorSalud,
  registrarExito,
  registrarFallo,
  type MemoriaCaidos,
} from "@/lib/canales-caidos";
import {
  desempaquetarCanales,
  recuentosDe,
  type PaqueteCanales,
} from "@/lib/canales-empaquetados";
import { useRemoteInput, useSpatialNav } from "@/hooks/use-spatial-nav";
import { useMarcado } from "@/hooks/use-marcado";
import { salirDeLaApp } from "@/lib/salir-de-la-app";
import { hayRed } from "@/lib/hay-red";
import { vistaDeLaUrl } from "@/lib/vista-de-la-url";
import { leerLocal } from "@/lib/almacen-local";
import { usePersistedJson } from "@/hooks/use-persisted-set";
import { useFavoritosDeCanal, useRecientesDeCanal } from "@/hooks/use-canales-guardados";
import { claveDeCanalEstable } from "@/lib/claves-canal";
import { TopNav } from "@/components/shell/top-nav";
import { VistaActiva } from "@/components/vista-activa";
import { LiveCardSkeleton } from "@/components/live-card-skeleton";

/**
 * `ssr: false`: `hls.js`/`mpegts.js` tocan `self` al importarse y el servidor daba 500.
 * Vive en el shell para que cambiar de pestaña no recree el `<video>` y corte la emisión.
 */
const LiveCard = dynamic(() => import("@/components/live-card").then((m) => m.LiveCard), {
  ssr: false,
  loading: () => <LiveCardSkeleton />,
});

const FullscreenPlayer = dynamic(
  () => import("@/components/fullscreen-player").then((m) => m.FullscreenPlayer),
  { ssr: false, loading: () => <div className="fixed inset-0 z-50 bg-app" /> }
);

const M3U_SOURCE = "gist.githubusercontent.com/stevndrz/…/gt.m3u";

/**
 * App Shell: scrollea la ventana con barras `fixed`, un solo canal sintonizado para
 * todas las vistas, y el mando en un sitio (`useSpatialNav` + Atrás y dígitos aquí).
 */
export function Dashboard({
  paquete,
  catalog,
  esTV,
}: {
  /** Formato de transporte, no objetos: casi la mitad eran nombres de clave repetidos. */
  paquete: PaqueteCanales;
  catalog: FilaDeTarjetas[];
  /**
   * ¿Cascarón de tele? Lo decide el servidor: leerlo aquí haría que servidor y cliente
   * pintaran pantallas distintas y fallara la hidratación.
   */
  esTV: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const shellRef = useRef<HTMLDivElement | null>(null);

  /**
   * El resto de la lista, ya con la primera pantalla pintada, desde una ruta cacheable.
   * Mientras no llega todo funciona; solo buscar y las categorías se quedan cortas.
   */
  const [completo, setCompleto] = useState<PaqueteCanales | null>(null);
  const datos = completo ?? paquete;
  /** No nada más montar: cuando no estorbe al arranque. Ver `arranque-lista.ts`. */
  const [pedirLista, setPedirLista] = useState(false);

  useEffect(() => {
    // Sin recorte, el HTML ya traía todo (`CANALES_EN_HTML=todos`).
    if (!paquete.recorte || !pedirLista) return undefined;
    // Una tele más vieja que `fetch` se queda con sus 200 canales en vez de tumbar el shell.
    if (typeof fetch === "undefined") return undefined;

    let vivo = true;
    fetch("/api/canales")
      .then((respuesta) => (respuesta.ok ? respuesta.json() : null))
      .then((lista: PaqueteCanales | null) => {
        // En transición: reconstruir 7.822 objetos y repintar la lista no puede
        // colarse por delante de lo que esté haciendo quien está mirando.
        if (vivo && lista?.canales?.length) startTransition(() => setCompleto(lista));
      })
      .catch(() => {});

    return () => {
      vivo = false;
    };
  }, [paquete, pedirLista]);

  /** Una sola pasada: reconstruye y numera a la vez (antes eran dos recorridos de 7.822). */
  const channels = useMemo(() => desempaquetarCanales(datos), [datos]);

  /**
   * En un navegador se abre Inicio; en el cascarón de la tele, el canal, que es lo que
   * se quiere. `?vista=` manda sobre las dos (lo usa `/peliculas` al volver).
   */
  const vistaPedida = vistaDeLaUrl(searchParams.get("vista"));
  /** Un enlace de invitación (`/?sala=8047`) abre en Mi enlace, que es quien entra en la sala. */
  const salaPedida = /^\d{4}$/.test(searchParams.get("sala") ?? "");
  const [view, setView] = useState<ViewId>(
    vistaPedida ?? (salaPedida ? "fuente" : esTV ? "player" : "home"),
  );

  /** Volver a la sala reciente: el iPhone cierra la app al cambiar de otra y arrancaba en Inicio. */
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!vistaPedida && haySalaReciente()) setView("fuente");
    // Solo al abrir: después manda la persona.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * La URL manda también después de montar. Se compara con el parámetro anterior
   * para no pisar las vistas elegidas dentro del shell, que no tocan la URL.
   */
  const [vistaPrevia, setVistaPrevia] = useState(vistaPedida);
  if (vistaPedida !== vistaPrevia) {
    setVistaPrevia(vistaPedida);
    if (vistaPedida) setView(vistaPedida);
  }
  const [lastView, setLastView] = useState<ViewId>("home");
  /** El directo está en imagen en imagen (lo avisa `LiveCard`). */
  const [pipVivo, setPipVivo] = useState(false);
  /** Último canal visto; `localStorage` no existe en el servidor, así que lo corrige un efecto. */
  const [ultimo, guardarUltimo] = usePersistedJson<UltimoCanal>("canalcasa:ultimo", { id: 0, nombre: "" });
  const [tunedId, setTunedId] = useState<number | null>(canalDeArranque(channels));
  /** Para no pisar al canal que la persona haya elegido mientras esto llegaba. */
  const arranqueAplicado = useRef(false);
  /** Solo lo escrito en Buscar: una búsqueda global filtraba Canales y el zapeo sin querer. */
  const [busqueda, setBusqueda] = useState("");
  /** Los ajustes se guardan en el aparato: la tele de casa se configura una vez. */
  const [settings, patchSettings] = usePersistedJson("canalcasa:ajustes", DEFAULT_PLAYBACK);

  /** Canales caídos en este aparato, para no tropezar siempre con los mismos. Ver `canales-caidos.ts`. */
  const [caidos, guardarCaidos] = usePersistedJson<{ mapa: MemoriaCaidos }>(
    "canalcasa:caidos",
    { mapa: {} },
  );

  /** Sin recorte, el HTML la traía entera; con él, cuando llega `/api/canales`. */
  const listaCompleta = !paquete.recorte || completo !== null;

  /** Por clave estable, no por posición: ver `claves-canal.ts`. */
  const favorites = useFavoritosDeCanal(channels, listaCompleta);
  const recents = useRecientesDeCanal(channels, listaCompleta);

  /**
   * Abrir en el último canal visto. Si no venía en el recorte se espera a la lista
   * completa: antes, con wifi flojo, la tele abría siempre en Canal 7.
   */
  useEffect(() => {
    // Nada guardado al abrir: ya está decidido, y lo que elija luego otra pestaña no mueve esta.
    if (leerLocal("canalcasa:ultimo") === null) arranqueAplicado.current = true;
    if (arranqueAplicado.current || !ultimo.nombre || channels.length === 0) return;
    const guardado = buscarUltimo(channels, ultimo);
    if (guardado !== null) {
      arranqueAplicado.current = true;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTunedId(guardado);
    } else if (listaCompleta) {
      arranqueAplicado.current = true;
    }
  }, [ultimo, channels, listaCompleta]);

  const ultimoFueraDelRecorte = Boolean(ultimo.nombre) && !completo && buscarUltimo(channels, ultimo) === null;
  useEffect(() => {
    if (pedirLista || !paquete.recorte) return undefined;
    const espera = esperaParaLaLista({ vista: view, ultimoFueraDelRecorte, esTV });
    if (espera === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- depende de `localStorage` (el último canal), que solo existe tras montar.
      setPedirLista(true);
      return undefined;
    }
    const id = window.setTimeout(() => setPedirLista(true), espera);
    return () => window.clearTimeout(id);
  }, [pedirLista, paquete.recorte, view, ultimoFueraDelRecorte, esTV]);

  useRemoteInput();

  const tuned = useMemo(
    () => channels.find((channel) => channel.id === tunedId) ?? channels[0] ?? null,
    [channels, tunedId],
  );

  /** Los caídos al final, sin desaparecer: con el mando dejas de pasar por ellos. */
  const visible = useMemo(
    () =>
      ordenarPorSalud(
        channels,
        caidos.mapa,
        // eslint-disable-next-line react-hooks/purity -- el reloj decide qué ha caducado
        Date.now(),
      ),
    [channels, caidos],
  );

  /** Los de la casa arriba del todo, iguales en todos los aparatos. */
  const deLaCasa = useMemo(() => canalesDeCasa(channels), [channels]);

  /** Una vez aquí y no por fila: `estaCaido` mira el reloj y serían 7.822 por render. */
  const idsCaidos = useMemo(() => {
    if (Object.keys(caidos.mapa).length === 0) return new Set<number>();
    // eslint-disable-next-line react-hooks/purity -- el reloj decide qué ha caducado
    const ahora = Date.now();
    const marcados = new Set<number>();
    for (const canal of channels) {
      if (estaCaido(caidos.mapa, claveDeCanal(canal.streamUrl), ahora)) marcados.add(canal.id);
    }
    return marcados;
  }, [channels, caidos]);

  /**
   * Lo que el reproductor aprende de cada canal, vía `onStateChange`. Un fallo solo cuenta con
   * internet: sin él fallan todos, y los que se intentaron ver quedaban apartados una semana.
   */
  const anotarSalud = useCallback(
    async (canalId: number, funciona: boolean) => {
      const canal = channels.find((item) => item.id === canalId);
      if (!canal?.streamUrl) return;
      if (!funciona && !(await hayRed())) return;
      const clave = claveDeCanal(canal.streamUrl);
      guardarCaidos((actual) => ({
        mapa: funciona
          ? registrarExito(actual.mapa, clave)
          : registrarFallo(actual.mapa, clave, Date.now()),
      }));
    },
    [channels, guardarCaidos],
  );

  const recentChannels = useMemo(
    () =>
      recents.ids
        .map((id) => channels.find((channel) => channel.id === id))
        .filter((channel): channel is Channel => Boolean(channel)),
    [recents.ids, channels],
  );

  /** Del paquete, para decir «Ver los 527» desde el primer fotograma. */
  const recuentos = useMemo(() => recuentosDe(datos), [datos]);

  /* ── Contexto de zapeo ────────────────────────────────────────────────
   * Lo que recorren ↑/↓ y ⏮/⏭: la sección del canal elegido (o la búsqueda), y al
   * llegar al final la siguiente, sin dar la vuelta. Ver `channels.ts`. */

  const casaNormalizada = useMemo(() => normalizarCasa(publicConfig.canalesDeCasa), []);
  const misCanales = useMemo(
    () => unirMisCanales(deLaCasa, channels.filter((canal) => favorites.ids.has(canal.id))),
    [deLaCasa, channels, favorites.ids],
  );
  /** Lo caro (clasificar y ordenar toda la lista): una vez por lista, no en cada estrella o fallo. */
  const indice = useMemo(() => indexarCanales(channels, casaNormalizada), [channels, casaNormalizada]);
  /** El que suena no se aparta aunque falle: se iba al final y «canal anterior» saltaba con él. */
  const sonando = tuned?.id ?? null;
  const apartados = useMemo(() => {
    if (sonando === null || !idsCaidos.has(sonando)) return idsCaidos;
    const resto = new Set(idsCaidos);
    resto.delete(sonando);
    return resto;
  }, [idsCaidos, sonando]);
  /** La cadena fija de secciones; se rehace al llegar la lista o cambiar un caído. */
  const cadena = useMemo(
    () => cadenaDeZapeo(indice, misCanales, apartados),
    [indice, misCanales, apartados],
  );

  /** `lista` por ids para sobrevivir a la lista completa; `tramo: null` = la del canal que suena. */
  const [zapeo, setZapeo] = useState<{
    lista: { titulo: string; ids: number[] } | null;
    tramo: TramoZapeo | null;
  }>({ lista: null, tramo: null });

  const secciones = useMemo<SeccionZapeo[]>(() => {
    if (!zapeo.lista) return cadena;
    const porId = new Map(channels.map((canal) => [canal.id, canal]));
    const canales = zapeo.lista.ids
      .map((id) => porId.get(id))
      .filter((canal): canal is Channel => Boolean(canal));
    return [{ clave: "lista", titulo: zapeo.lista.titulo, canales }];
  }, [zapeo.lista, cadena, channels]);

  /** Si el canal que suena ya no está en el contexto, se usa el de su sección. */
  const contexto = useMemo(() => {
    if (!tuned) return { secciones: cadena, tramo: { desde: 0, hasta: 0 }, lista: [] as Channel[] };
    /** `ampliarTramo` también al elegir: con el último de una sección, ↓ era una flecha muerta. */
    const base = zapeo.tramo ?? tramoDeCanal(secciones, tuned.id);
    if (base) {
      const tramo = ampliarTramo(secciones, base, tuned.id);
      const lista = canalesDelTramo(secciones, tramo);
      if (lista.some((canal) => canal.id === tuned.id)) return { secciones, tramo, lista };
    }
    const deducido = tramoDeCanal(cadena, tuned.id);
    const propio = deducido ? ampliarTramo(cadena, deducido, tuned.id) : { desde: 0, hasta: 0 };
    const lista = canalesDelTramo(cadena, propio);
    return { secciones: cadena, tramo: propio, lista: lista.length > 0 ? lista : [tuned] };
  }, [tuned, zapeo.tramo, secciones, cadena]);

  const navigate = useCallback((next: ViewId) => {
    setView(next);
    if (next !== "player") setLastView(next);
  }, []);

  /**
   * Depende de `recents.push` y no de `recents`: con el objeto, `select` cambiaba en cada
   * zapeo y se repintaban 121 tarjetas en vez de una.
   */
  const anotarReciente = recents.push;

  /** Poner un canal: lo que hacen todas las rutas, se elija o se zapee. */
  const sintonizar = useCallback(
    (channel: Channel) => {
      setTunedId(channel.id);
      anotarReciente(channel.id);
      // Marcado como aplicado para que lo guardado no pise esta elección.
      arranqueAplicado.current = true;
      guardarUltimo({ id: channel.id, nombre: channel.name, clave: claveDeCanalEstable(channel) });
    },
    [anotarReciente, guardarUltimo],
  );

  /** Elegir un canal: su contexto pasa a ser su sección (`tramo: null`). */
  const select = useCallback(
    (channel: Channel) => {
      sintonizar(channel);
      setZapeo({ lista: null, tramo: null });
    },
    [sintonizar],
  );

  /** Sintonizar y ocupar la pantalla. Es lo que se pide desde la lista. */
  const tune = useCallback(
    (channel: Channel) => {
      select(channel);
      setView("player");
    },
    [select],
  );

  /** Ampliar sin tocar el contexto: con `tune` se perdía lo que se venía zapeando. */
  const expandir = useCallback(
    (channel: Channel) => {
      sintonizar(channel);
      setView("player");
    },
    [sintonizar],
  );

  /** Desde Buscar: ↓ recorre los resultados, no la sección del canal. */
  const tuneDesdeBusqueda = useCallback(
    (channel: Channel, resultados: Channel[], titulo: string) => {
      sintonizar(channel);
      setZapeo({ lista: { titulo, ids: resultados.map((canal) => canal.id) }, tramo: { desde: 0, hasta: 0 } });
      setView("player");
    },
    [sintonizar],
  );

  /** Zapear conserva el contexto y, en un extremo, le suma la sección vecina. */
  const alZapear = useCallback(
    (channel: Channel) => {
      sintonizar(channel);
      const mismas = contexto.secciones === secciones;
      setZapeo((actual) => ({
        lista: mismas ? actual.lista : null,
        tramo: ampliarTramo(contexto.secciones, contexto.tramo, channel.id),
      }));
    },
    [sintonizar, contexto, secciones],
  );

  /** Zapear dentro del contexto, en un sentido u otro, sin dar la vuelta. */
  const zap = useCallback(
    (delta: number) => {
      if (!tuned) return;
      const destino = stepChannel(contexto.lista, tuned.id, delta);
      if (destino) alZapear(destino);
    },
    [tuned, contexto.lista, alZapear],
  );

  /** Solo el silencio pedido por una persona: el del arranque dejaría la app muda para siempre. */
  const recordarSilencio = useCallback(
    (mudo: boolean) => patchSettings({ startUnmuted: !mudo }),
    [patchSettings],
  );

  const handleBack = useCallback(() => {
    if (view === "player") {
      // Hay que salir del fullscreen del navegador antes, o se queda en él
      // mostrando la navegación por debajo.
      if (typeof document !== "undefined" && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      navigate(lastView === "player" ? "canales" : lastView);
    } else if (view !== "home") {
      navigate("home");
    } else {
      /** En el cascarón de la tele Atrás es la única salida (y Samsung lo exige); en el navegador no hace nada. */
      salirDeLaApp();
    }
  }, [view, lastView, navigate]);

  /** Los dígitos marcan el número entero del canal, como en una tele. Ver `lib/marcado.ts`. */
  const { marcado, noExiste, previsto, pulsarDigito } = useMarcado(channels, tune);

  // El vídeo se despega del borde superior si la página scrollea por debajo.
  // Esta marca en <html> es la que globals.css consulta para bloquearlo.
  useEffect(() => {
    const root = document.documentElement;
    if (view === "player") root.setAttribute("data-player", "on");
    else root.removeAttribute("data-player");
    return () => root.removeAttribute("data-player");
  }, [view]);

  const { focusFirst } = useSpatialNav({
    rootRef: shellRef,
    onBack: handleBack,
    onDigit: pulsarDigito,
    enabled: view !== "player",
  });

  // Un mando no tiene Tab: sin foco las flechas no hacen nada. Se reintenta mientras
  // la vista diferida siga en «cargando», en vez de dejar el foco en la barra.
  useEffect(() => {
    if (view === "player") return undefined;
    let intentos = 0;
    let id = 0;
    const intentar = () => {
      const cargando = shellRef.current?.querySelector("[data-vista-cargando]");
      if (cargando && intentos++ < 40) {
        id = window.setTimeout(intentar, 80);
        return;
      }
      focusFirst();
    };
    id = window.setTimeout(intentar, 60);
    return () => window.clearTimeout(id);
  }, [view, focusFirst]);

  if (channels.length === 0) {
    return (
      <div className="grid h-dvh place-items-center px-8 text-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">No se pudo cargar la lista</h1>
          <p className="mt-3 text-sm text-muted">
            Revisa la variable <code className="font-mono text-muted">M3U_URL</code> o tu
            conexión, y vuelve a intentarlo.
          </p>
          <button
            type="button"
            data-nav="button"
            autoFocus
            onClick={() => router.refresh()}
            className="mt-7 inline-flex min-h-[50px] items-center rounded-2xl bg-accent px-7 text-base font-medium text-accent-on"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  /** Las dos vistas que llevan la señal en directo encima. */
  const conReproductor = view === "home" || view === "canales";
  /** En imagen en imagen la tarjeta sigue montada (oculta), o la ventanita se cerraría. */
  const directoFlotando = pipVivo && !conReproductor && view !== "player";

  return (
    <div ref={shellRef} className="app-shell">
      {/* Fuera durante la reproducción: es `fixed` con z-60 y el reproductor
          va en z-50, así que si no flotaría por encima del vídeo. */}
      {view !== "player" && <TopNav view={view} onNavigate={navigate} />}

      {/* Lo que se está marcando, grande y arriba a la derecha, como en un
          televisor. Sin esto el marcado es invisible y no se sabe si el mando
          registró la tecla. `aria-live` para que también se anuncie.

          En la capa de diálogo (70) y no en la 50: la barra va en la 60 y,
          con la página desplazada, «Sin canal» asomaba por detrás de ella.
          Cristal SIN desenfoque: a pantalla completa va encima del vídeo. */}
      {(marcado || noExiste) && (
        <div
          className="pointer-events-none fixed right-[var(--margen)] top-[var(--margen)] z-[var(--capa-dialogo)] flex min-w-[5ch] flex-col items-end rounded-[var(--radio-md)] bg-[var(--cristal-fuerte)] px-6 py-4 text-right shadow-[var(--sombra-2)] ring-1 ring-[var(--borde-fuerte)]"
          role="status"
          aria-live="polite"
        >
          {noExiste ? (
            <span className="text-2xl font-semibold text-tinta-1">Sin canal</span>
          ) : (
            <>
              {/* El número, lo más grande de la pantalla: se lee a tres metros. */}
              <span className="text-[calc(var(--texto-3xl)*1.8)] font-bold leading-none tabular-nums tracking-wide text-tinta-1">
                {marcado}
              </span>
              <span className="mt-2 max-w-[18ch] truncate text-lg text-tinta-2">
                {previsto ? previsto.name : "…"}
              </span>
            </>
          )}
        </div>
      )}

      <section className="content">
        {/* Cada pantalla tiene su `<h1>`. Inicio no pinta título (la portada
            es la señal en directo), así que va solo para el lector de
            pantalla, y antes del reproductor para que sea lo primero. */}
        {view === "home" && <h1 className="sr-only">Inicio</h1>}

        {/* Solo Inicio y Canales: en las demás no se monta, y así no se gasta
            ancho de banda en segundo plano. */}
        {/* En Canales, en franja (ver `.live-slot.is-franja`). La clase cambia
            y el elemento no: así la señal no se desmonta al pasar de Inicio a
            Canales. */}
        {(conReproductor || directoFlotando) && tuned && (
          <div
            className={
              directoFlotando ? "live-slot is-flotando" : view === "canales" ? "live-slot is-franja" : "live-slot"
            }
            inert={directoFlotando}
          >
            <LiveCard
              channel={tuned}
              settings={settings}
              onExpand={expandir}
              onNext={() => zap(1)}
              onPrev={() => zap(-1)}
              onSilencio={recordarSilencio}
              onSalud={anotarSalud}
              onImagenEnImagen={setPipVivo}
            />
          </div>
        )}

        <VistaActiva
          view={view}
          channels={channels}
          visible={visible}
          tuned={tuned}
          favorites={favorites}
          recentChannels={recentChannels}
          catalog={catalog}
          deLaCasa={deLaCasa}
          idsCaidos={idsCaidos}
          indice={indice}
          recuentos={recuentos}
          totalCanales={datos.total}
          busqueda={busqueda}
          settings={settings}
          m3uSource={M3U_SOURCE}
          onBusquedaChange={setBusqueda}
          onSelect={select}
          onTune={tune}
          onTuneDesdeBusqueda={tuneDesdeBusqueda}
          onPatchSettings={patchSettings}
        />
      </section>

      {view === "player" && tuned && (
        <FullscreenPlayer
          channel={tuned}
          // El contexto de zapeo, no la lista entera: lo que recorren ↑/↓.
          // Ver `contexto`.
          playlist={contexto.lista}
          // La guía, en cambio, recorre todas las secciones (la cadena
          // entera, o los resultados de Buscar si se llegó desde ahí).
          secciones={contexto.secciones}
          settings={settings}
          onTune={alZapear}
          onSilencio={recordarSilencio}
          onSalud={anotarSalud}
          onExit={() => navigate(lastView === "player" ? "home" : lastView)}
        />
      )}
    </div>
  );
}

export default Dashboard;
