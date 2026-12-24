import { PaginaCatalogo } from "@/components/catalog/pagina-catalogo";
import type { FiltroDeUrl } from "@/lib/catalog/filtro-de-url";

export default function AnimePage({ searchParams }: { searchParams: Promise<FiltroDeUrl> }) {
  return <PaginaCatalogo seccion="anime" searchParams={searchParams} />;
}
