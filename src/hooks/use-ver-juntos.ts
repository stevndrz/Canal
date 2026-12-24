"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { publicConfig } from "@/lib/config";
import {
  canalDeSala,
  contestaAlHola,
  leerMensaje,
  esMasNueva,
  estadoDe,
  quienDirige,
  type EstadoPersona,
  type MensajeSala,
  type PeliculaDeSala,
  type VideoDeSala,
} from "@/lib/ver-juntos/sala";
import { registrarSala } from "@/lib/reproduccion/metricas";
import { abrirCanalDeSala, type CanalDeSala } from "@/lib/ver-juntos/conexion";
import { ESPERA_PULSO_MS, esEco, pulsoVigente, type Esperado } from "@/lib/ver-juntos/eco";
import { leerSalaRecordada, recordarSala, tocarSala, type Perfil } from "@/lib/ver-juntos/recordar";

/**
 * «Ver juntos» con Pusher (client events y presencia). Escucha al `<video>`, uno dirige con
 * su pulso, sin compensar relojes, y quien llega no manda hasta sincronizarse.
 */

/** Por debajo de esto no se corrige: cada salto pequeño es un tirón visible. */
const TOLERANCIA_S = 1.5;
/** Safari congela la página en segundo plano y el socket muere sin avisar: se rehace al volver. */
const REHACER_TRAS_MS = 5000;
/** Cada cuánto cuenta quien dirige por dónde va. */
const PULSO_MS = 5000;
/** Lo que calla el pulso de quien vuelve a una sala con gente: primero oye por dónde van. */
const OIR_PRIMERO_MS = 3000;
/** Segundos de la cuenta atrás de «Empezar». */
export const CUENTA_S = 3;
/** Lo que dura en pantalla «Steven pausó». */
const AVISO_MS = 2500;

const EVENTO = "client-mensaje";

export type EstadoSala = "fuera" | "sin-configurar" | "conectando" | "conectada" | "error";

export interface Miembro {
  id: string;
  nombre: string;
  /** Viendo, en pausa o fuera de la app un momento. */
  estado?: EstadoPersona;
}

/** Lo que pasó en otro aparato y merece un aviso breve en este. */
export interface AvisoSala {
  nombre: string;
  que: "pausó" | "reanudó" | "saltó";
  /** Para que dos avisos iguales seguidos se vean como dos. */
  n: number;
}

export interface OpcionesSala {
  /** El alias y el id de este aparato; sin perfil no se entra. */
  perfil: Perfil | null;
  /** El código de la sala; vacío = fuera, no se conecta nada. */
  codigo: string;
}

/** En marcha, o parada pasado el principio. */
function empezada(v: HTMLVideoElement | null): boolean {
  return Boolean(v && (!v.paused || v.currentTime >= 1));
}

export function useVerJuntos({ perfil, codigo }: OpcionesSala) {
  const configurada = Boolean(publicConfig.pusherKey);
  const yo = perfil?.id ?? "";
  const canalSala = perfil && codigo ? canalDeSala(codigo) : "";

  /** Lo escriben solo las devoluciones de Pusher; el estado visible se deriva. */
  const [conexion, setConexion] = useState<{ canal: string; estado: "conectada" | "error" } | null>(null);
  const [miembros, setMiembros] = useState<Miembro[]>([]);
  const [pelicula, setPelicula] = useState<PeliculaDeSala | null>(null);
  const [elemento, setElemento] = useState<HTMLVideoElement | null>(null);
  /** El navegador no dejó arrancar el vídeo sin un toque de la persona. */
  const [necesitaToque, setNecesitaToque] = useState(false);
  /** Arrancó mudo porque el navegador solo dejaba eso: mejor sincronizado y mudo que parado. */
  const [silenciadoPorSala, setSilenciadoPorSala] = useState(false);
  /** 3, 2, 1… o `null` sin cuenta atrás. */
  const [cuenta, setCuenta] = useState<number | null>(null);
  const [aviso, setAviso] = useState<AvisoSala | null>(null);
  /** Lo último que contó cada uno de sí mismo (mensaje `aqui`). */
  const [aquiDe, setAquiDe] = useState<Record<string, { visible: boolean; viendo: boolean }>>({});
  /** Quien estaba y se le cortó: se le sigue viendo, apagado, hasta que vuelva. */
  const [fueron, setFueron] = useState<Miembro[]>([]);
  /** Cómo está este aparato, para su propio círculo. */
  const [yoViendo, setYoViendo] = useState(false);

  const canalRef = useRef<CanalDeSala | null>(null);
  const elementoRef = useRef<HTMLVideoElement | null>(null);
  /** Lo último que la sala le pidió al vídeo local: sus eventos son eco. */
  const esperadoRef = useRef<Esperado | null>(null);
  /** Un estado que llegó antes de que el vídeo supiera su duración, y cuándo. */
  const pendienteRef = useRef<Esperado | null>(null);
  const callarHastaRef = useRef(0);
  const sincronizadoRef = useRef(false);
  const necesitaToqueRef = useRef(false);
  /** Cuándo mandó este aparato algo suyo por última vez (play, pausa o salto de la persona). Ver `pulsoVigente`. */
  const accionLocalRef = useRef(0);
  /** El play-y-pausa de «Empezar» que desbloquea el sonido: no es de nadie. */
  const desbloqueandoRef = useRef(false);
  /** Al acabar la cuenta atrás no había vídeo todavía: arranca en cuanto llegue. */
  const arrancarAlLlegarRef = useRef(false);
  /** Orden de llegada que ve este aparato, `yo` incluido. */
  const ordenRef = useRef<string[]>([]);
  const peliculaRef = useRef(pelicula);
  const miembrosRef = useRef(miembros);
  const codigoRef = useRef(codigo);
  const avisosRef = useRef(0);

  useEffect(() => {
    // Cada sala tiene su película. Tras montar: en el servidor no hay `sessionStorage`.
    const recordada = leerSalaRecordada();
    const suya = codigo && recordada?.codigo === codigo ? recordada.pelicula : null;
    peliculaRef.current = suya;
    sincronizadoRef.current = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPelicula(suya);
  }, [codigo]);

  useEffect(() => {
    peliculaRef.current = pelicula;
    miembrosRef.current = miembros;
    codigoRef.current = codigo;
    elementoRef.current = elemento;
  });

  const estado: EstadoSala = !canalSala
    ? "fuera"
    : !configurada
      ? "sin-configurar"
      : conexion?.canal === canalSala
        ? conexion.estado
        : "conectando";

  const dirige = quienDirige(pelicula, miembros.map((m) => m.id)) ?? yo;
  const dirijo = dirige === yo;
  const dirijoRef = useRef(dirijo);
  useEffect(() => {
    dirijoRef.current = dirijo;
  });

  /** Manda a los demás. Sin suscripción (aún, o ya) no hace nada, y nunca rompe la reproducción. */
  const enviar = useCallback((mensaje: MensajeSala) => {
    canalRef.current?.enviar(mensaje);
  }, []);

  /** Le cuenta a la sala cómo está este aparato: delante o no, viendo o no. */
  const contarAqui = useCallback(() => {
    const v = elementoRef.current;
    enviar({ tipo: "aqui", visible: document.visibilityState === "visible", viendo: Boolean(v && !v.paused) });
  }, [enviar]);

  const estadoActual = useCallback((pulso = false): MensajeSala | null => {
    const v = elementoRef.current;
    if (!v) return null;
    return { tipo: "estado", tiempo: v.currentTime, pausado: v.paused, pulso };
  }, []);

  /** Adopta la película si es más nueva que la que había. */
  const adoptar = useCallback((recibida: PeliculaDeSala) => {
    if (!esMasNueva(recibida, peliculaRef.current)) return;
    peliculaRef.current = recibida;
    // Película nueva: hasta que quien dirige cuente por dónde va, este
    // aparato no manda nada.
    sincronizadoRef.current = false;
    setPelicula(recibida);
    recordarSala({ codigo: codigoRef.current, pelicula: recibida });
  }, []);

  /** `play()` sin gesto: se insiste en silencio y se avisa; solo si ni así, se pide el toque. */
  const arrancar = useCallback((v: HTMLVideoElement, tiempo: number) => {
    esperadoRef.current = { tiempo, pausado: false, desde: Date.now() };
    v.play().catch((error: unknown) => {
      if ((error as { name?: string })?.name !== "NotAllowedError") return;
      if (v.muted) {
        necesitaToqueRef.current = true;
        setNecesitaToque(true);
        registrarSala("no_arranco", { mudo: 1 });
        return;
      }
      v.muted = true;
      esperadoRef.current = { tiempo, pausado: false, desde: Date.now() };
      v.play()
        .then(() => {
          setSilenciadoPorSala(true);
          registrarSala("sin_sonido");
        })
        .catch(() => {
          // Ni en silencio (modo de bajo consumo del iPhone, por ejemplo).
          v.muted = false;
          necesitaToqueRef.current = true;
          setNecesitaToque(true);
          registrarSala("no_arranco", { mudo: 0 });
        });
    });
  }, []);

  /** Lleva el `<video>` local al estado que manda otro aparato. */
  const aplicar = useCallback(
    (tiempo: number, pausado: boolean, pulso = false) => {
      const v = elementoRef.current;
      if (!v) return;

      /*
       * Sin metadatos, Safari descarta `currentTime`: se aparca hasta `loadedmetadata`.
       * Hasta entonces no cuenta como sincronizado (su play mandaría a todos al segundo 0).
       */
      if (v.readyState < 1) {
        pendienteRef.current = { tiempo, pausado, desde: Date.now() };
        if (!pausado && v.paused) arrancar(v, tiempo);
        return;
      }
      pendienteRef.current = null;
      const yaIba = sincronizadoRef.current;
      sincronizadoRef.current = true;

      const saltar = Math.abs(v.currentTime - tiempo) > TOLERANCIA_S;
      const pausar = pausado && !v.paused;
      const reproducir = !pausado && v.paused;
      // Eco solo si se toca el vídeo: esperarlo en cada pulso se tragaba la pausa siguiente.
      if (!saltar && !pausar && !reproducir) return;
      esperadoRef.current = { tiempo: saltar ? tiempo : v.currentTime, pausado, desde: Date.now() };

      // Un salto que llega con el pulso no lo pidió nadie: es que este aparato
      // se había quedado atrás (o adelantado). Si ya iba con la sala, se cuenta.
      if (saltar && pulso && yaIba) registrarSala("desincronia", { s: Math.round(Math.abs(v.currentTime - tiempo)), atras: v.currentTime < tiempo ? 1 : 0 });
      if (saltar) v.currentTime = tiempo;
      if (pausar) v.pause();
      if (reproducir) arrancar(v, tiempo);
    },
    [arrancar],
  );

  /** El toque que pide `necesitaToque`: dentro del gesto, el navegador deja. */
  const unirse = useCallback(() => {
    const v = elementoRef.current;
    if (!v) return;
    v.muted = false;
    // El evento `play` que sigue lo recoge `contar`: pide el estado de nuevo.
    v.play().catch(() => {});
  }, []);

  const activarSonido = useCallback(() => {
    const v = elementoRef.current;
    if (v) v.muted = false;
    setSilenciadoPorSala(false);
  }, []);

  /** Quien eligió dirige: cuenta por dónde va para que los demás le sigan. */
  const elegir = useCallback(
    (video: VideoDeSala) => {
      if (!yo) return;
      const actual = peliculaRef.current;
      if (actual && actual.video.url === video.url && actual.por === yo) return;
      const nueva: PeliculaDeSala = { video, version: (actual?.version ?? 0) + 1, por: yo };
      peliculaRef.current = nueva;
      sincronizadoRef.current = true;
      setPelicula(nueva);
      recordarSala({ codigo: codigoRef.current, pelicula: nueva });
      enviar({ tipo: "video", pelicula: nueva });
    },
    [yo, enviar],
  );

  /** «Retomar» lleva a toda la sala a ese segundo, en pausa; es una orden explícita, la pulse quien la pulse. */
  const irA = useCallback(
    (tiempo: number) => {
      sincronizadoRef.current = true;
      aplicar(tiempo, true);
      enviar({ tipo: "estado", tiempo, pausado: true });
    },
    [aplicar, enviar],
  );

  // --- Cuenta atrás ------------------------------------------------------------
  const lanzarCuenta = useCallback(() => setCuenta(CUENTA_S), []);

  useEffect(() => {
    if (cuenta === null) return;
    const id = window.setTimeout(() => {
      if (cuenta > 1) {
        setCuenta(cuenta - 1);
        return;
      }
      setCuenta(null);
      // Todos a la vez desde donde estén; el pulso iguala lo que quede. Quien arranca ya va con la sala.
      sincronizadoRef.current = true;
      const v = elementoRef.current;
      if (v) arrancar(v, v.currentTime);
      else arrancarAlLlegarRef.current = true;
    }, 1000);
    return () => window.clearTimeout(id);
  }, [cuenta, arrancar]);

  /** Play y pausa dentro del toque: Safari solo deja sonar desde un gesto y la cuenta atrás no lo es. */
  const empezar = useCallback(() => {
    const v = elementoRef.current;
    if (v && v.paused) {
      /* Ese play no se cuenta a la sala: el otro aparato arrancaba ya, durante la cuenta atrás. */
      desbloqueandoRef.current = true;
      esperadoRef.current = { tiempo: v.currentTime, pausado: true, desde: Date.now() };
      v.play()
        .then(() => v.pause())
        .catch(() => {})
        // Sus eventos llegan un instante después; la cuenta atrás dura segundos.
        .finally(() => window.setTimeout(() => (desbloqueandoRef.current = false), 400));
    }
    enviar({ tipo: "empezar" });
    lanzarCuenta();
  }, [enviar, lanzarCuenta]);

  // --- La conexión ----------------------------------------------------------
  useEffect(() => {
    if (!canalSala || !configurada || !perfil) return;
    let cancelado = false;
    sincronizadoRef.current = false;
    ordenRef.current = [];

    const nombres = new Map<string, string>();
    const publicar = () => {
      setMiembros(ordenRef.current.map((id) => ({ id, nombre: nombres.get(id) ?? "Alguien" })));
    };

    const avisar = (de: string | undefined, que: AvisoSala["que"]) => {
      const nombre = de ? nombres.get(de) : undefined;
      if (!nombre) return;
      avisosRef.current += 1;
      setAviso({ nombre, que, n: avisosRef.current });
    };

    let pulsoPendiente = 0;
    const recibir = (dato: unknown, de: string | undefined) => {
      const mensaje = leerMensaje(dato);
      if (!mensaje || cancelado) return;

      if (mensaje.tipo === "aqui") {
        if (de) setAquiDe((antes) => ({ ...antes, [de]: { visible: mensaje.visible, viendo: mensaje.viendo } }));
        return;
      }
      if (mensaje.tipo === "hola") {
        contarAqui();
        if (peliculaRef.current) enviar({ tipo: "video", pelicula: peliculaRef.current });
        const dirige = quienDirige(peliculaRef.current, ordenRef.current);
        const actual = estadoActual();
        if (actual && contestaAlHola({ yo: perfil.id, dirige, pregunta: de }, empezada(elementoRef.current))) enviar(actual);
        return;
      }
      if (mensaje.tipo === "video") {
        adoptar(mensaje.pelicula);
        // Por versión y autor, no por objeto: la misma película como objeto nuevo abría un bucle.
        const mia = peliculaRef.current;
        if (esMasNueva(mia, mensaje.pelicula)) enviar({ tipo: "video", pelicula: mia! });
        return;
      }
      if (mensaje.tipo === "empezar") {
        lanzarCuenta();
        return;
      }
      // Estado. El pulso solo lo sigue quien no dirige; lo demás —un play, una
      // pausa o un salto de cualquiera— lo siguen todos.
      if (mensaje.pulso) {
        if (dirijoRef.current) return;
        // Un instante de espera y, si entre tanto la persona tocó algo, fuera:
        // ese pulso salió antes de saberlo. Ver `pulsoVigente` (eco.ts).
        window.clearTimeout(pulsoPendiente);
        pulsoPendiente = window.setTimeout(() => {
          if (cancelado || dirijoRef.current || !pulsoVigente(Date.now(), accionLocalRef.current)) return;
          // Lo que la película avanzó mientras esperaba.
          aplicar(mensaje.tiempo + (mensaje.pausado ? 0 : ESPERA_PULSO_MS / 1000), mensaje.pausado, true);
        }, ESPERA_PULSO_MS);
        return;
      }
      const v = elementoRef.current;
      if (!mensaje.pulso && v) {
        if (mensaje.pausado && !v.paused) avisar(de, "pausó");
        else if (!mensaje.pausado && v.paused) avisar(de, "reanudó");
        else if (Math.abs(v.currentTime - mensaje.tiempo) > 10) avisar(de, "saltó");
      }
      // Una orden de alguien manda sobre el pulso que estuviera esperando.
      window.clearTimeout(pulsoPendiente);
      aplicar(mensaje.tiempo, mensaje.pausado);
    };

    // La conexión es la de todas las salas (`lib/ver-juntos/conexion.ts`):
    // aquí solo va lo que esta sala hace con ella.
    const canal = abrirCanalDeSala(perfil, codigo, EVENTO, {
      miembros: (lista, por) => {
        if (cancelado) return;
        const antes = ordenRef.current;
        ordenRef.current = lista.map((m) => m.id);
        if (por === "entrada") nombres.clear();
        for (const m of lista) nombres.set(m.id, m.nombre);
        if (por === "alta") {
          setFueron((fuera) => fuera.filter((x) => ordenRef.current.indexOf(x.id) < 0));
        } else if (por === "baja") {
          // Lo normal es que vuelva enseguida (el iPhone corta la conexión al
          // cambiar de app): su círculo se queda, apagado, en vez de desaparecer.
          for (const id of antes) {
            if (ordenRef.current.includes(id)) continue;
            const nombre = nombres.get(id);
            if (nombre) setFueron((fuera) => [...fuera.filter((x) => x.id !== id), { id, nombre, estado: "ausente" }]);
            setAquiDe((aqui) => {
              const resto = { ...aqui };
              delete resto[id];
              return resto;
            });
          }
        }
        publicar();
      },
      // Suscrito. Corre también al reconectar.
      dentro: () => {
        if (cancelado) return;
        setConexion({ canal: canalSala, estado: "conectada" });
        // Quien llega pide el estado, y cuenta su película: la más nueva gana.
        enviar({ tipo: "hola" });
        contarAqui();
        // Quien vuelve deja de estar «fuera».
        setFueron((fuera) => fuera.filter((m) => ordenRef.current.indexOf(m.id) < 0));
        if (peliculaRef.current) enviar({ tipo: "video", pelicula: peliculaRef.current });
        if (ordenRef.current[0] === perfil.id) sincronizadoRef.current = true;
        else callarHastaRef.current = Date.now() + OIR_PRIMERO_MS;
      },
      mensaje: recibir,
      error: (motivo) => {
        if (cancelado) return;
        setConexion({ canal: canalSala, estado: "error" });
        if (motivo === "conexion") registrarSala("corte", { motivo });
        else registrarSala("sin_conexion", { motivo });
      },
    });
    canalRef.current = canal;

    let ocultaDesde = 0;
    const alCambiarVisibilidad = () => {
      if (document.visibilityState === "hidden") {
        ocultaDesde = Date.now();
        // Puede ser lo último que este aparato alcance a decir antes de que
        // el sistema lo congele: que se va un momento, y que sigue en la sala.
        contarAqui();
        tocarSala();
        return;
      }
      contarAqui();
      if (!ocultaDesde || Date.now() - ocultaDesde < REHACER_TRAS_MS) return;
      registrarSala("corte", { motivo: "segundo_plano", s: Math.round((Date.now() - ocultaDesde) / 1000) });
      ocultaDesde = 0;
      canal.rehacer();
    };
    document.addEventListener("visibilitychange", alCambiarVisibilidad);
    // «Sigo aquí»: mientras se esté en la sala, su recuerdo no caduca.
    const latido = window.setInterval(() => tocarSala(), 60_000);

    return () => {
      window.clearInterval(latido);
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
      /** Quien se va pausa a todos; también al salir de Mi enlace, porque la pausa local llega tarde. */
      const v = elementoRef.current;
      let despedida = false;
      if (canal.suscrito() && v && !v.paused && (dirijoRef.current || sincronizadoRef.current)) {
        enviar({ tipo: "estado", tiempo: v.currentTime, pausado: true });
        despedida = true;
      }
      cancelado = true;
      // Colgar en el mismo instante perdía la despedida (medido: el mensaje
      // no llegaba al otro). Medio segundo le da tiempo a salir.
      window.clearTimeout(pulsoPendiente);
      canal.cerrar(despedida ? 500 : 0);
      canalRef.current = null;
      ordenRef.current = [];
      setMiembros([]);
      setFueron([]);
      setAquiDe({});
    };
  }, [canalSala, codigo, configurada, perfil, enviar, estadoActual, aplicar, adoptar, lanzarCuenta, contarAqui]);

  // --- Lo que hace el vídeo local, se cuenta --------------------------------
  useEffect(() => {
    if (!elemento || !canalSala) return;
    const contar = (evento: Event) => {
      if (desbloqueandoRef.current) return;
      // Lo que acabamos de aplicar desde fuera es eco: no se devuelve.
      const ahora = { tiempo: elemento.currentTime, pausado: elemento.paused };
      if (esEco(esperadoRef.current, ahora, Date.now(), TOLERANCIA_S, evento.type as "play" | "pause" | "seeked")) {
        return;
      }
      /* Lo hizo la persona, no era eco: se borra lo esperado, o un play seguido se tomaba por eco. */
      esperadoRef.current = null;
      if (pendienteRef.current) return;
      if (!dirijoRef.current && !sincronizadoRef.current) return;
      if (necesitaToqueRef.current) {
        // El primer play tras el bloqueo es aceptar, no una orden: se pide el estado de la sala.
        necesitaToqueRef.current = false;
        setNecesitaToque(false);
        enviar({ tipo: "hola" });
        return;
      }
      const actual = estadoActual();
      if (actual) {
        accionLocalRef.current = Date.now();
        enviar(actual);
      }
    };
    // Si la persona quita el silencio con el botón del reproductor, el aviso
    // de «Toca para activar el sonido» sobra.
    const alVolumen = () => {
      if (!elemento.muted) setSilenciadoPorSala(false);
    };
    // Lo aparcado por llegar antes que los metadatos (ver `aplicar`).
    const alMetadatos = () => {
      const pendiente = pendienteRef.current;
      if (!pendiente) return;
      // Con lo que la película avanzó en los demás mientras aquí cargaba.
      const cargando = pendiente.pausado ? 0 : (Date.now() - pendiente.desde) / 1000;
      aplicar(pendiente.tiempo + cargando, pendiente.pausado);
    };
    if (arrancarAlLlegarRef.current) {
      arrancarAlLlegarRef.current = false;
      arrancar(elemento, elemento.currentTime);
    }
    // Viendo o en pausa: para el círculo de este aparato, aquí y en los demás.
    const alMarcha = () => {
      setYoViendo(!elemento.paused);
      contarAqui();
    };
    elemento.addEventListener("play", alMarcha);
    elemento.addEventListener("pause", alMarcha);
    elemento.addEventListener("loadedmetadata", alMetadatos);
    elemento.addEventListener("volumechange", alVolumen);
    elemento.addEventListener("play", contar);
    elemento.addEventListener("pause", contar);
    elemento.addEventListener("seeked", contar);
    return () => {
      elemento.removeEventListener("play", alMarcha);
      elemento.removeEventListener("pause", alMarcha);
      elemento.removeEventListener("loadedmetadata", alMetadatos);
      elemento.removeEventListener("volumechange", alVolumen);
      elemento.removeEventListener("play", contar);
      elemento.removeEventListener("pause", contar);
      elemento.removeEventListener("seeked", contar);
    };
  }, [elemento, canalSala, enviar, estadoActual, aplicar, arrancar, contarAqui]);

  // --- Pulso de quien dirige ------------------------------------------------
  useEffect(() => {
    if (estado !== "conectada" || !dirijo) return;
    const id = window.setInterval(() => {
      // Sin empezar no hay nada que corregir, y a quien ya la esté viendo lo devolvería a 0:00.
      if (Date.now() < callarHastaRef.current || !empezada(elementoRef.current)) return;
      const actual = estadoActual(true);
      if (actual) enviar(actual);
    }, PULSO_MS);
    return () => window.clearInterval(id);
  }, [estado, dirijo, enviar, estadoActual]);

  // --- El aviso «Steven pausó» se va solo -----------------------------------
  useEffect(() => {
    if (!aviso) return;
    const id = window.setTimeout(() => setAviso(null), AVISO_MS);
    return () => window.clearTimeout(id);
  }, [aviso]);

  const conectada = estado === "conectada";
  return {
    estado,
    /** Quién está en la sala, por orden de llegada, este aparato incluido. */
    miembros: conectada
      ? miembros.map((m): Miembro => ({
          ...m,
          estado: m.id === yo ? (yoViendo ? "viendo" : "activo") : estadoDe(aquiDe[m.id]),
        }))
      : [],
    /** Quien estaba y se le cortó la conexión: se pinta apagado, por si vuelve. */
    ausentes: conectada ? fueron.filter((f) => !miembros.some((m) => m.id === f.id)) : [],
    yo,
    pelicula,
    elegir,
    /** Este aparato dirige (su pulso corrige a los demás). */
    dirijo,
    cuenta,
    empezar,
    irA,
    aviso,
    necesitaToque,
    silenciadoPorSala,
    unirse,
    activarSonido,
    /** Para `NativePlayer`: le dice a la sala cuál es el `<video>`. */
    alVideo: setElemento,
  };
}
