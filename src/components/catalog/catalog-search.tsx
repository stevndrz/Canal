"use client";

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { Clock, Search, SearchX, WifiOff, X } from "lucide-react";
import { useBuscarTitulos } from "@/hooks/use-buscar-titulos";
import type { OrdenCatalogo } from "@/lib/catalog/discover";
import type { CardItem } from "@/lib/media-item";
import { MediaCard } from "@/components/media/media-card";
import { EstadoVacio } from "./estado-vacio";

const ORDENES: { id: OrdenCatalogo; label: string }[] = [
  { id: "populares", label: "Más populares" },
  { id: "top", label: "Mejor valoradas" },
  { id: "recientes", label: "Más recientes" },
];

/**
 * Cine y series: héroe, cabecera y catálogo o resultados. Al escribir el catálogo se
 * recoge para que los resultados queden bajo el campo y no fuera de la pantalla.
 */
export function CatalogSearch({
  initialQuery = "",
  orden = "populares",
  cabecera,
  titulo,
  filtros,
  destacada,
  children,
}: {
  /** Consulta previa si la URL traía `?q=`: el campo arranca ya escrita. */
  initialQuery?: string;
  /** Criterio activo del selector de orden. */
  orden?: OrdenCatalogo;
  /** El héroe, a sangre. Se recoge mientras se busca. */
  cabecera?: ReactNode;
  /** El nombre de la sección. Se recoge mientras se busca. */
  titulo?: ReactNode;
  /** Las píldoras de tipo y género. Se recogen mientras se busca. */
  filtros?: ReactNode;
  /**
   * La primera fila, pegada al héroe y ANTES del título y los filtros, como en
   * la referencia del dueño: bajo la portada se ve qué hay, no un formulario.
   * Se recoge mientras se busca.
   */
  destacada?: ReactNode;
  /** El catálogo (filas o cuadrícula). Lo sustituyen los resultados. */
  children?: ReactNode;
}) {
  const router = useRouter();
  /** La sección donde se está (`/peliculas`, `/series`, `/anime`): buscar no saca de ella. */
  const ruta = usePathname();
  const [valor, setValor] = useState(initialQuery);
  const { resultados, pendiente, buscable, estado } = useBuscarTitulos(valor);
  const campo = useRef<HTMLInputElement | null>(null);

  const limpia = valor.trim();
  const buscando = limpia.length > 0;

  /** Scroll de antes de buscar, para volver a él al vaciar el campo (antes de pintar, sin salto). */
  const scrollAntes = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (buscando) {
      window.scrollTo(0, 0);
    } else if (scrollAntes.current !== null) {
      window.scrollTo(0, scrollAntes.current);
      scrollAntes.current = null;
    }
  }, [buscando]);

  const escribir = (siguiente: string) => {
    if (!buscando && siguiente.trim()) scrollAntes.current = window.scrollY;
    setValor(siguiente);
    // Vaciado a mano: hay que quitar `?q=` o el servidor no manda filas ni héroe.
    if (buscando && !siguiente.trim()) quitarConsultaDeLaUrl();
  };

  /** Quita `?q=` sin tocar el resto de filtros: vuelves justo donde estabas. */
  const quitarConsultaDeLaUrl = () => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("q")) return;
    params.delete("q");
    const cadena = params.toString();
    router.replace(cadena ? `${ruta}?${cadena}` : ruta, { scroll: false });
  };

  /** `useCallback`: una función nueva por tecla repintaría cientos de tarjetas memoizadas. */
  const abrirResultado = useCallback(
    (item: CardItem) => {
      const [mediaType, ...resto] = item.key.split("-");
      router.push(`/peliculas/${mediaType}/${resto.join("-")}`);
    },
    [router],
  );

  /** Borra la búsqueda y la `?q=` (para que recargar no la resucite), sin tocar los filtros. */
  const limpiar = () => {
    setValor("");
    campo.current?.focus();
    quitarConsultaDeLaUrl();
  };

  /**
   * Enter sin recargar la app (el `<form>` queda para quien no tiene JS). Soltar el campo
   * cierra el teclado en pantalla y deja ver los resultados.
   */
  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (!limpia) return;
    const params = new URLSearchParams(window.location.search);
    params.set("q", limpia);
    params.delete("pagina");
    router.replace(`${ruta}?${params.toString()}`, { scroll: false });
    campo.current?.blur();
  };

  /**
   * Escape con texto solo borra: sin parar la propagación, el Atrás de `useSpatialNav`
   * sacaba de la sección. Las flechas las resuelve `saleDelCampo`.
   */
  const teclas = (evento: KeyboardEvent<HTMLInputElement>) => {
    if (evento.key === "Escape" && valor) {
      evento.preventDefault();
      evento.stopPropagation();
      limpiar();
    }
  };

  const cambiarOrden = (siguiente: OrdenCatalogo) => {
    if (siguiente === orden) return;
    const params = new URLSearchParams(window.location.search);
    if (siguiente === "populares") params.delete("orden");
    else params.set("orden", siguiente);
    params.delete("pagina");
    const cadena = params.toString();
    router.push(cadena ? `${ruta}?${cadena}` : ruta);
  };

  return (
    <>
      {!buscando && cabecera}

      <div className={`screen tv-safe catalogo ${cabecera && !buscando ? "has-hero" : ""}`}>
        {!buscando && destacada && <div className="catalogo-destacada">{destacada}</div>}

        <div className="catalogo-cabecera">
          {!buscando && titulo}

          <div className="catalogo-controles">
            <form action={ruta} method="get" role="search" className="catalogo-buscador-form" onSubmit={enviar}>
              <label className="catalogo-buscador-campo">
                <span className="sr-only">Buscar películas y series</span>
                <Search aria-hidden="true" />
                <input
                  ref={campo}
                  type="search"
                  name="q"
                  data-nav="input"
                  value={valor}
                  onChange={(evento) => escribir(evento.target.value)}
                  onKeyDown={teclas}
                  placeholder="Buscar película o serie"
                  autoComplete="off"
                  enterKeyHint="search"
                />
                {/* Aspa: solo existe mientras hay texto. Un toque borra la
                    búsqueda y devuelve el catálogo. 44 px de objetivo aunque
                    el icono sea pequeño. */}
                {buscando && (
                  <button
                    type="button"
                    data-nav="button"
                    onClick={limpiar}
                    aria-label="Borrar búsqueda y volver al catálogo"
                    title="Borrar y volver al catálogo"
                    className="catalogo-buscador-borrar"
                  >
                    <X aria-hidden="true" />
                  </button>
                )}
              </label>
            </form>

            {!buscando && filtros}

            {/* El orden no pinta nada sobre una búsqueda: TMDB devuelve los
                resultados por relevancia. Se recoge con lo demás. */}
            {!buscando && (
              <label className="catalogo-orden-campo">
                <span className="catalogo-orden-etiqueta">Ordenar</span>
                <select
                  data-nav="input"
                  value={orden}
                  onChange={(evento) => cambiarOrden(evento.target.value as OrdenCatalogo)}
                  aria-label="Ordenar catálogo"
                  className="catalogo-orden"
                >
                  {ORDENES.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>

        {buscando ? (
          <div className="catalogo-resultados" aria-live="polite">
            <Resultados
              consulta={limpia}
              buscable={buscable}
              pendiente={pendiente}
              estado={estado}
              resultados={resultados}
              onOpen={abrirResultado}
            />
          </div>
        ) : (
          children
        )}
      </div>
    </>
  );
}

/** Un estado cada vez: el esqueleto cubre la espera para que «No encontramos…» no parpadee. */
function Resultados({
  consulta,
  buscable,
  pendiente,
  estado,
  resultados,
  onOpen,
}: {
  consulta: string;
  buscable: boolean;
  pendiente: boolean;
  estado: "ok" | "no-disponible" | "limitado";
  resultados: (CardItem & { key: string })[];
  onOpen: (item: CardItem) => void;
}) {
  // Con una letra no se pregunta a nadie: TMDB devuelve ruido. Es una ayuda,
  // no un «vacío», así que va sin icono ni panel.
  if (!buscable) return <p className="catalogo-ayuda">Escribe al menos dos letras</p>;

  if (pendiente) {
    // Las mismas piezas que el esqueleto del catálogo: la forma de lo que va
    // a llegar, no una frase sola en medio de la pantalla.
    return (
      <div className="grid-results" role="status" aria-label={`Buscando «${consulta}»`}>
        {Array.from({ length: 12 }, (_, indice) => (
          <div className="esqueleto-cartel" key={indice} />
        ))}
      </div>
    );
  }

  if (estado === "limitado") {
    return (
      <EstadoVacio
        Icono={Clock}
        titulo="Demasiadas búsquedas seguidas"
        detalle="Espera un momento y vuelve a intentarlo."
      />
    );
  }

  if (estado === "no-disponible") {
    return (
      <EstadoVacio
        Icono={WifiOff}
        titulo="La búsqueda de películas no está disponible ahora"
        detalle="Suele arreglarse sola en unos minutos. La tele en directo funciona como siempre."
        accion={{ href: "/?vista=canales", texto: "Ver la tele en directo" }}
      />
    );
  }

  if (resultados.length === 0) {
    return (
      <EstadoVacio
        Icono={SearchX}
        titulo={`No encontramos «${consulta}»`}
        detalle="Prueba con otra palabra o con el título en inglés."
      />
    );
  }

  return (
    <div className="catalogo-aparece">
      <h2 className="catalogo-resultados-titulo">
        {resultados.length === 1 ? "1 resultado" : `${resultados.length} resultados`}
      </h2>
      <div className="grid-results">
        {resultados.map((item) => (
          <MediaCard key={item.key} item={item} posterMode onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}
