"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Info } from "lucide-react";
import { ServerPicker } from "./server-picker";
import {
  buildEmbedUrl,
  getProviders,
  ordenarParaTelevisor,
  type EmbedProvider,
} from "@/lib/catalog/providers";
import type { ManualStream, MediaType, PlaybackSource } from "@/lib/catalog/types";
import type { RespuestaStream, ServidorStream } from "@/lib/resolvers/types";
import { registrarCarga, type ConteoDeCargas } from "@/lib/reproduccion/marco-en-bucle";
import { rescateEnTele } from "@/lib/reproduccion/rescate-en-tele";
import { enLaAppDeAndroid } from "@/lib/salir-de-la-app";
import { useAppDeAndroid } from "@/hooks/use-app-de-android";
import { claveDeTitulo } from "@/lib/progreso";
import { esTeclaAtras } from "@/hooks/use-spatial-nav";
import { accionDeTecla } from "@/lib/teclas-mando";

/** Espera antes de ofrecer otro servidor: lo justo para que arranque un embed lento en una tele vieja. */
const ESPERA_ANTES_DE_OFRECER_MS = 12_000;

/** Para los de puerta antirrobot ya se sabe cómo fallan: esperar doce segundos era «se queda cargando». */
const ESPERA_CON_PUERTA_MS = 4_000;

// En TV, cuándo se saca a la persona del reproductor de un proveedor y si se
// tira el servidor: `lib/reproduccion/rescate-en-tele.ts`.

// El reproductor nativo arrastra hls.js: solo se descarga si la ficha usa un
// enlace propio, no cuando se delega en el iframe del proveedor.
const NativePlayer = dynamic(() => import("@/components/native-player"), {
  ssr: false,
  loading: () => <div className="ficha-marco is-cargando" />,
});

/**
 * Reproductor de la ficha: `<video>` propio para enlaces propios, embeds para TMDB.
 * Cambiar de embed lo decide la persona: desde fuera no se sabe si funciona.
 */
export function FichaReproductor({
  fuente,
  titulo,
  claveBase,
  tmdbId,
  mediaType,
  temporada,
  episodio,
  spokenInSpanish,
  enTelevisor,
  servidoresIniciales,
  pantallaLimpia = false,
  onSalir,
}: {
  fuente: PlaybackSource;
  titulo: string;
  /**
   * Misma clave que la tarjeta (`"tv-tmdb-125988"`), de la que cuelga el progreso.
   * Rehacerla desde el `tmdbId` guardaba en otra clave y la barra no salía nunca.
   */
  claveBase: string;
  /** Sin tmdbId no hay catálogo que consultar: solo sirven los enlaces propios. */
  tmdbId: number | null;
  mediaType: MediaType;
  temporada: number;
  episodio: number;
  spokenInSpanish: boolean;
  /** Lo decide el servidor con el `User-Agent`; ver `respaldo`. */
  enTelevisor: boolean;
  /** Servidores ya comprobados en el servidor antes de pintar (`lib/catalog/disponibilidad.ts`). */
  servidoresIniciales?: ServidorStream[];
  /** Modo cine en la tele: solo el vídeo, sin franja de servidores. Ver `ReproductorCatalogo`. */
  pantallaLimpia?: boolean;
  /** Atrás desde el vídeo en pantalla limpia: vuelve a la ficha de un golpe. */
  onSalir?: () => void;
}) {
  if (fuente.kind === "manual") {
    return (
      <section className="ficha-reproductor">
        <NativePlayer
          streams={fuente.streams}
          title={titulo}
          claveProgreso={
            mediaType === "tv"
              ? claveDeTitulo(claveBase, temporada, episodio)
              : claveBase
          }
        />
      </section>
    );
  }

  if (!tmdbId) {
    return (
      <section className="ficha-reproductor">
        <div className="ficha-sin-fuente">
          <Info aria-hidden="true" />
          <p>No se puede reproducir esta ficha</p>
          <span>
            Le falta el identificador de TMDB, que es lo que usan los servidores para encontrar
            el título.
          </span>
        </div>
      </section>
    );
  }

  return (
    // La key reinicia el componente —y con él el servidor elegido— al cambiar
    // de título o episodio, sin efectos que copien props a estado.
    <ReproductorCatalogo
      key={`${tmdbId}|${mediaType}|${temporada}|${episodio}`}
      titulo={titulo}
      claveBase={claveBase}
      tmdbId={tmdbId}
      mediaType={mediaType}
      temporada={temporada}
      episodio={episodio}
      spokenInSpanish={spokenInSpanish}
      enTelevisor={enTelevisor}
      servidoresIniciales={servidoresIniciales}
      pantallaLimpia={pantallaLimpia}
      onSalir={onSalir}
    />
  );
}

/** Con TMDB: mientras responde `/api/stream` se enseña el mismo primer embed, sin parpadeo. */
function ReproductorCatalogo({
  titulo,
  claveBase,
  tmdbId,
  mediaType,
  temporada,
  episodio,
  spokenInSpanish,
  enTelevisor,
  servidoresIniciales,
  pantallaLimpia,
  onSalir,
}: {
  titulo: string;
  /** La clave del título; de ella cuelga la del progreso. Ver `FichaReproductor`. */
  claveBase: string;
  tmdbId: number;
  mediaType: MediaType;
  temporada: number;
  episodio: number;
  spokenInSpanish: boolean;
  enTelevisor: boolean;
  servidoresIniciales?: ServidorStream[];
  pantallaLimpia: boolean;
  onSalir?: () => void;
}) {
  /**
   * Pantalla limpia: en la app de Android, donde Atrás llega aunque el foco esté dentro del
   * iframe, el mando entra solo en el vídeo y no hace falta la franja de abajo. En Tizen o en
   * el navegador de la tele Atrás no sale del iframe: ahí la franja es la única salida.
   */
  const limpia = useAppDeAndroid() && enTelevisor && pantallaLimpia;
  const servidores = useServidores(
    tmdbId,
    titulo,
    mediaType,
    temporada,
    episodio,
    servidoresIniciales,
  );
  // El padre monta esto con una key por título/episodio: no llega una elección vieja.
  const [elegidoId, setElegidoId] = useState<string | null>(null);
  /**
   * Descartados en esta ficha: solos cuando nuestro marco se recarga en bucle, o a mano
   * cuando la persona dice que no se ve (desde fuera de un iframe no se sabe).
   */
  const [descartados, setDescartados] = useState<Set<string>>(new Set());
  const cargas = useRef<ConteoDeCargas | null>(null);
  /** Se guarda el ID y no un booleano: al cambiar de servidor no hay que apagar nada. */
  const [avisarPara, setAvisarPara] = useState<string | null>(null);
  /**
   * Si el mando puede entrar en el vídeo del proveedor. Empieza cerrado: sin gesto dentro
   * del marco, el navegador ya bloquea los popunder.
   */
  const [marcoAbierto, setMarcoAbierto] = useState(false);
  const marcoRef = useRef<HTMLIFrameElement | null>(null);

  /** Respaldo mientras responde `/api/stream`: el que llegará primero, para no cargar dos veces. */
  const respaldo = useMemo<ServidorStream | null>(() => {
    // Con la lista ya comprobada no se adivina: adivinar enseñaba el «Not Found» de Vimeus.
    if (servidoresIniciales && servidoresIniciales.length > 0) return servidoresIniciales[0];

    // `map` + `find` y no `return` en un bucle: el compilador de React no memoiza eso.
    // Nunca uno que haya que comprobar: si no tiene el episodio, sería su «Not Found».
    const lista = (enTelevisor ? ordenarParaTelevisor(getProviders()) : getProviders()).filter(
      (provider) => !provider.compruebaPorEstado,
    );
    const candidatos = lista.map((provider) => ({
      provider,
      url: buildEmbedUrl(provider, mediaType, {
        tmdbId,
        season: temporada,
        episode: episodio,
      }),
    }));
    const primero = candidatos.find(
      (candidato): candidato is { provider: EmbedProvider; url: string } => candidato.url !== null
    );
    return primero
      ? {
          id: primero.provider.id,
          // «Servidor 1» fijo: `getProviders()` numera la lista completa y en series saldría «Servidor 2».
          label: "Servidor 1",
          tipo: "embed",
          url: primero.url,
          puertaAntirrobot: primero.provider.puertaAntirrobot,
          subtitulos: primero.provider.spanishSubtitles,
        }
      : null;
  }, [mediaType, tmdbId, temporada, episodio, enTelevisor, servidoresIniciales]);

  // Memoizado: de su identidad depende que el reproductor se reinicie o no.
  const activo: ServidorStream | null = useMemo(() => {
    // Un servidor que se recarga en bucle no es una opción: se salta, aunque
    // sea el elegido a mano, porque ahí no se ve nada de todos modos.
    const sirve = (servidor: ServidorStream) => !descartados.has(servidor.id);
    const utiles = servidores.filter(sirve);
    const elegido = utiles.find((servidor) => servidor.id === elegidoId);
    const deRespaldo = respaldo && sirve(respaldo) ? respaldo : null;
    return elegido ?? utiles[0] ?? deRespaldo;
  }, [elegidoId, servidores, respaldo, descartados]);

  /**
   * Cuenta las cargas de NUESTRO marco para descartar al que se recarga en bucle.
   * No ve las recargas de un marco anidado (VidSrc): eso se evita con el orden.
   */
  const descartar = useCallback((servidorId: string) => {
    setDescartados((previos) =>
      previos.has(servidorId) ? previos : new Set(previos).add(servidorId),
    );
  }, []);

  /** A mano es darle otra oportunidad: si seguía descartado, su botón no hacía nada. */
  const elegirServidor = useCallback((servidorId: string) => {
    cargas.current = null;
    setDescartados((previos) => new Set([...previos].filter((id) => id !== servidorId)));
    setElegidoId(servidorId);
  }, []);

  /** Todos otra vez, desde el primero: en una tele no hay forma de recargar la página. */
  const empezarDeNuevo = useCallback(() => {
    cargas.current = null;
    setDescartados(new Set());
    setElegidoId(null);
  }, []);

  /** El reloj de «esto no arranca»: no mide el vídeo (no se puede), solo cuánto lleva mirando. */
  const servidorActivoId = activo?.id;

  /** Cada servidor empieza cerrado: cambiar de uno no hereda el permiso. */
  const [servidorDelPermiso, setServidorDelPermiso] = useState<string | null>(null);
  /**
   * En pantalla limpia el mando está siempre dentro del vídeo del proveedor, como al abrir una
   * película en cualquier app de tele; también tras un rescate que pasó al siguiente servidor.
   */
  const dentroSiempre = limpia && activo?.tipo !== "video" && Boolean(servidorActivoId);
  const abierto = dentroSiempre || (marcoAbierto && servidorDelPermiso === servidorActivoId);

  const abrirMarco = useCallback(() => {
    if (!servidorActivoId) return;
    setServidorDelPermiso(servidorActivoId);
    setMarcoAbierto(true);
    // El foco se entrega en el mismo gesto: con un mando, si no se mueve solo,
    // la persona se queda pulsando flechas sin que pase nada.
    requestAnimationFrame(() => marcoRef.current?.focus());
  }, [servidorActivoId]);

  /** El botón de entrar, para devolverle el foco al salir (solo TV). */
  const entrarBtnRef = useRef<HTMLButtonElement | null>(null);

  /** Devuelve el foco en el siguiente fotograma: el botón de entrar aún no está pintado. */
  const cerrarMarco = useCallback(() => {
    setMarcoAbierto(false);
    requestAnimationFrame(() => entrarBtnRef.current?.focus());
  }, []);

  /** En la tele el botón de entrar viene enfocado: sin foco inicial el mando no tiene de dónde partir. */
  useEffect(() => {
    if (!enTelevisor || abierto || !servidorActivoId) return;
    entrarBtnRef.current?.focus({ preventScroll: true });
  }, [enTelevisor, abierto, servidorActivoId]);

  /**
   * Atrás sale de los controles antes que del modo cine: en captura, porque
   * `NavegacionCatalogo` también lo escucha y cerraría las dos cosas.
   */
  useEffect(() => {
    if (!abierto) return;
    const alAtras = (event: KeyboardEvent) => {
      if (!esTeclaAtras(event)) return;
      event.preventDefault();
      event.stopPropagation();
      if (dentroSiempre) {
        // Un solo Atrás hasta la ficha; el foco lo pone ella en «Reproducir».
        onSalir?.();
        return;
      }
      cerrarMarco();
    };
    window.addEventListener("keydown", alAtras, true);
    return () => window.removeEventListener("keydown", alAtras, true);
  }, [abierto, cerrarMarco, dentroSiempre, onSalir]);

  /** En la tele, el play/pausa del mando entra a los controles del embed (con directo manda `NativePlayer`). */
  const esEmbed = activo?.tipo !== "video";

  /** El foco entra solo al marco: sin él, OK y las flechas no llegarían al reproductor. */
  useEffect(() => {
    if (!dentroSiempre) return;
    const id = requestAnimationFrame(() => marcoRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [dentroSiempre, servidorActivoId]);
  useEffect(() => {
    if (!enTelevisor || !esEmbed || abierto || !servidorActivoId) return;
    const alMando = (event: KeyboardEvent) => {
      if (accionDeTecla(event) !== "reproducir") return;
      event.preventDefault();
      abrirMarco();
    };
    window.addEventListener("keydown", alMando);
    return () => window.removeEventListener("keydown", alMando);
  }, [enTelevisor, esEmbed, abierto, servidorActivoId, abrirMarco]);

  useEffect(() => {
    if (!servidorActivoId) return;
    const reloj = setTimeout(
      () => setAvisarPara(servidorActivoId),
      activo?.puertaAntirrobot ? ESPERA_CON_PUERTA_MS : ESPERA_ANTES_DE_OFRECER_MS,
    );
    return () => clearTimeout(reloj);
  }, [servidorActivoId, activo?.puertaAntirrobot]);

  /**
   * Salida sola en la tele cuando el mando ya no llega (foco dentro del iframe).
   * Ya no tira un servidor que puede estar sonando; la regla, en `rescateEnTele`.
   */
  useEffect(() => {
    if (!enTelevisor || !abierto || !esEmbed || !servidorActivoId) return;
    const rescate = rescateEnTele({
      conPuerta: Boolean(activo?.puertaAntirrobot),
      atrasLlega: enLaAppDeAndroid(),
    });
    if (!rescate) return;
    const idAlAbrir = servidorActivoId;
    const reloj = setTimeout(() => {
      cerrarMarco();
      if (rescate.descartar) descartar(idAlAbrir);
    }, rescate.esperaMs);
    return () => clearTimeout(reloj);
  }, [enTelevisor, abierto, esEmbed, servidorActivoId, activo?.puertaAntirrobot, cerrarMarco, descartar]);

  const ofrecerCambio = avisarPara === servidorActivoId;
  /** En la tele se pinta también con el marco abierto: es la única salida visible. */
  const mostrarAviso = descartados.size > 0 || (ofrecerCambio && !!activo) || !abierto || enTelevisor;

  const alCargarMarco = useCallback(() => {
    const servidorId = activo?.id;
    if (!servidorId) return;
    const veredicto = registrarCarga(cargas.current, servidorId, Date.now());
    cargas.current = veredicto.conteo;
    if (veredicto.enBucle) descartar(servidorId);
  }, [activo?.id, descartar]);

  /** Hoy siempre es `url`: el proxy de Vimeus está desconectado (ver `buildIframeUrl`). */
  const urlIframe = activo?.urlEmbed ?? activo?.url ?? "";

  /**
   * Vacía el `src` al ocultarse: `<Activity>` conserva el DOM y un iframe ajeno no se
   * puede pausar, así que la película seguía sonando bajo el canal.
   */
  useLayoutEffect(() => {
    const marco = marcoRef.current;
    if (!marco || !urlIframe) return;
    if (marco.getAttribute("src") !== urlIframe) marco.src = urlIframe;
    return () => {
      marco.src = "about:blank";
    };
  }, [urlIframe]);

  /** Identidad estable: un array nuevo por render reiniciaba el vídeo en la tele. */
  const streamDirecto = useMemo<ManualStream[]>(
    () => (activo ? [{ label: titulo, url: activo.url, type: "auto" }] : []),
    [titulo, activo],
  );

  // Todos los servidores se quedaron en bucle: decirlo, en vez de dejar una
  // rueda girando para siempre como hacía antes.
  if (!activo && descartados.size > 0) {
    return (
      <section className="ficha-reproductor">
        <div className="ficha-sin-fuente">
          <Info aria-hidden="true" />
          <p>Ningún servidor llegó a cargar</p>
          <span>
            Se probaron todos. En el navegador de un televisor es lo habitual cuando sus
            comprobaciones antirrobot no pasan. Prueba desde el teléfono, o usa «Mi enlace»
            con un enlace propio.
          </span>
          <button
            type="button"
            data-nav="button"
            className="secondary"
            autoFocus={enTelevisor}
            onClick={empezarDeNuevo}
          >
            Volver a intentarlo
          </button>
        </div>
      </section>
    );
  }

  if (!activo) {
    return (
      <section className="ficha-reproductor">
        <div className="player-surface ficha-marco is-cargando" />
      </section>
    );
  }

  return (
    <section className="ficha-reproductor">
      <div className="ficha-conjunto">
        <div className="player-surface ficha-marco">
          {activo.tipo === "video" ? (
            /* Enlace directo de un addon: `<video>` propio, la única vía sin anuncios
               y la única donde se puede recordar por dónde iba. */
            <NativePlayer
              streams={streamDirecto}
              title={titulo}
              claveProgreso={
                mediaType === "tv" ? claveDeTitulo(claveBase, temporada, episodio) : claveBase
              }
            />
          ) : (
            /* Sin `sandbox`: con él ningún proveedor reproducía y varios lo detectan. */
            <iframe
              // Un marco nuevo por servidor: cambiar solo el `src` deja dentro
              // el historial del anterior, y con él su bucle de recargas.
              key={activo.id}
              ref={marcoRef}
              src={urlIframe}
              title={titulo}
              onLoad={alCargarMarco}
              /* Con `-1` el mando no entra, y sin gesto dentro no hay pop-ups. Ver `marcoAbierto`. */
              tabIndex={abierto ? 0 : -1}
              allowFullScreen
              allow="autoplay; encrypted-media; fullscreen"
              referrerPolicy="origin"
            />
          )}
        </div>

        {/* Acciones, no lecciones.

            Aquí se explicaba en un párrafo qué proveedor traía subtítulos y
            cuál se recargaba en los televisores. Era información verdadera y
            en el sitio equivocado: quien está mirando una pantalla que no
            arranca no quiere leer sobre servidores, quiere pasar al siguiente.
            Los subtítulos ya se ven donde toca —la insignia de cada botón del
            selector de abajo— y aquí solo quedan los mandos.

            **«Probar otro servidor» se queda, y es necesario.** La
            comprobación del servidor (`disponibilidad.ts`) solo cubre «no
            tengo ese título». Los otros fallos —que lo tenga pero su
            reproductor dé error, o que su puerta antirrobot dé vueltas en un
            marco nieto— siguen sin poder verse desde fuera de un iframe ajeno
            (medido: 14 navegaciones reales, 1 evento `load`). Es lo único que
            cubre TODOS los modos de fallo, incluidos los que aún no
            conocemos.

            UN solo bloque al pie del vídeo, no dos barras apiladas cada una
            con su propio borde y relleno: eso era lo que hacía que, con más
            de un servidor, el pie del reproductor pesara tanto como el vídeo
            mismo. Aviso y selector comparten aquí un único borde y un único
            padding; cada uno por dentro es solo una fila. */}
        {/* Sin nada que decir ni que ofrecer, el bloque no existe: antes había
            siempre un texto de relleno para que no quedara una caja vacía, y
            la respuesta correcta es no pintar la caja. En TV se pinta también
            con el marco abierto, para enseñar la salida. */}
        {!limpia && (mostrarAviso || servidores.length > 1) && (
        <div className="ficha-controles">
          {mostrarAviso && (
          <div className="ficha-aviso" role="status">
            {descartados.size > 0 && (
              <span>
                Se {descartados.size === 1 ? "saltó" : "saltaron"} {descartados.size}{" "}
                servidor{descartados.size === 1 ? "" : "es"}.
              </span>
            )}

            {/* La salida primero: cuando hace falta, es lo que se busca. */}
            {ofrecerCambio && activo && (
              <button
                type="button"
                data-nav="button"
                className="ficha-aviso-accion"
                onClick={() => descartar(activo.id)}
              >
                Probar otro servidor
              </button>
            )}

            {/* Entregar el mando al reproductor ajeno, a propósito. Mientras
                no se pulse, el foco no entra en el marco y sus popunder se
                quedan sin el gesto que necesitan para abrir pestañas. Un
                enlace discreto y no un botón grande en ratón —ahí casi nunca
                hace falta, el clic sobre el vídeo ya entra en el marco—; en TV
                es la acción principal y lleva su propio aviso. */}
            {!abierto && (
              <>
                {/* Solo TV: qué va a pasar dentro, en una línea. El volumen no
                    se selecciona en pantalla en ningún servidor: sale de las
                    teclas de volumen del mando, que el sistema atiende siempre,
                    también con el foco dentro del vídeo. */}
                {enTelevisor && (
                  <span>
                    Pulsa OK para entrar: ahí valen play, pausa y flechas. El volumen sale de
                    las teclas de volumen del mando.
                  </span>
                )}
                <button
                  ref={entrarBtnRef}
                  type="button"
                  data-nav="button"
                  className="ficha-aviso-accion is-suave"
                  onClick={() => abrirMarco()}
                >
                  {enTelevisor ? "Manejar el vídeo con el mando" : "Usar los controles del servidor"}
                </button>
              </>
            )}

            {/* Solo TV, con el marco abierto: la salida visible. Atrás también
                la hace (ver el efecto de captura de arriba), pero con el foco
                dentro del iframe ajeno Atrás no llega a la página y el botón es
                la única salida que se ve. */}
            {abierto && enTelevisor && (
              <>
                <span>Estás manejando el vídeo — Atrás para volver a la app.</span>
                <button
                  type="button"
                  data-nav="button"
                  className="ficha-aviso-accion is-suave"
                  onClick={cerrarMarco}
                >
                  Volver a la app
                </button>
              </>
            )}
          </div>
          )}

          {/* Al pie del vídeo, no suelto en la página: es un control de este
              reproductor, y cuando la imagen no se ve la mano ya está ahí. */}
          <ServerPicker
            providers={servidores.map((servidor) => ({
              id: servidor.id,
              label: servidor.label,
              subtitulos: servidor.subtitulos,
              latino: servidor.latino,
            }))}
            activeId={activo.id}
            onSelect={elegirServidor}
            nota={
              /* Lo seguro (se rodó en español) aparte de lo que solo se puede pedir (subtítulos). */
              spokenInSpanish ? (
                <span className="ficha-marca is-si">Hablada en español</span>
              ) : servidores.some((servidor) => servidor.subtitulos) ? (
                // Solo si algún servidor de la lista los trae: desde que murió
                // VidSrc (oct. 2026) ninguno, y la marca sería una promesa falsa.
                <span className="ficha-marca is-quiza">Subtítulos en español</span>
              ) : null
            }
          />
        </div>
        )}
      </div>
    </section>
  );
}

/** Los servidores del título, en una sola llamada a `/api/stream`. */
function useServidores(
  tmdbId: number,
  titulo: string,
  mediaType: MediaType,
  temporada: number,
  episodio: number,
  /** Lo que ya calculó el servidor: se parte de ahí en vez de de una lista vacía. */
  iniciales: ServidorStream[] = [],
): ServidorStream[] {
  const [servidores, setServidores] = useState<ServidorStream[]>(iniciales);

  useEffect(() => {
    // Cada parámetro por separado: son primitivos y el efecto solo se repite
    // cuando cambia de verdad el título o el episodio pedido.
    const controlador = new AbortController();
    const params = new URLSearchParams({
      tmdbId: String(tmdbId),
      title: titulo,
      type: mediaType,
      season: String(temporada),
      episode: String(episodio),
    });
    fetch(`/api/stream?${params}`, { signal: controlador.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<RespuestaStream>;
      })
      .then((data) =>
        setServidores(
          (data.servidores ?? []).filter(
            (servidor) => typeof servidor.url === "string" && /^https?:\/\//i.test(servidor.url)
          )
        )
      )
      .catch(() => {
        /* Abortado o la ruta falló: se queda el fallback de VidSrc. */
      });

    return () => controlador.abort();
  }, [tmdbId, titulo, mediaType, temporada, episodio]);

  return servidores;
}
