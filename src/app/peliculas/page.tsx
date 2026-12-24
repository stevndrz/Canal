import { PaginaCatalogo } from "@/components/catalog/pagina-catalogo";
import type { FiltroDeUrl } from "@/lib/catalog/filtro-de-url";

export default function PeliculasPage({ searchParams }: { searchParams: Promise<FiltroDeUrl> }) {
  return <PaginaCatalogo seccion="peliculas" searchParams={searchParams} />;
}
