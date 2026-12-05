import { EsqueletoSuperior } from "@/components/esqueleto-superior";
import { EsqueletoCatalogo } from "@/components/esqueleto-catalogo";

/**
 * Respaldo prefetcheado al entrar en Películas, Series o Anime; es el mismo dibujo
 * que el `<Suspense>` de `page.tsx` para que la pantalla no cambie dos veces.
 */
export default function CargandoCatalogo() {
  return (
    // Sin `bg-black`, igual que `pagina-catalogo.tsx`: con negro puro aquí y el
    // fondo de la app allí, el fondo cambiaba al terminar de cargar.
    <div className="app-shell" aria-busy="true" aria-label="Cargando el catálogo">
      <EsqueletoSuperior />
      <EsqueletoCatalogo />
    </div>
  );
}
