import { Suspense } from "react";
import { headers } from "next/headers";
import { Dashboard } from "@/components/dashboard";
import { EsqueletoSuperior } from "@/components/esqueleto-superior";
import { EsqueletoPortada } from "@/components/esqueleto-portada";
import { getCatalogSections } from "@/lib/catalog/catalog";
import type { CatalogSection } from "@/lib/catalog/types";
import type { FilaDeTarjetas } from "@/components/catalog/catalog-row";
import { catalogToCard } from "@/lib/media-item";
import {
  QUE_SE_PINTA,
  posicionesIniciales,
  recortarPaquete,
  type PaqueteCanales,
} from "@/lib/canales-empaquetados";
import { paqueteDeCanales } from "@/lib/lista-canales";
import { serverConfig } from "@/lib/config.server";
import { publicConfig } from "@/lib/config";
import { normalizeChannelName } from "@/lib/text";
import { esTelevisorUA } from "@/lib/dispositivo";

/**
 * Sin `force-dynamic`: bajo `cacheComponents` sobra. Cachear el HTML ahorraría al
 * servidor, no a la tele; lo que se nota son los bytes, de eso va el recorte de abajo.
 */

/** `CANALES_EN_HTML=todos`: marcha atrás del recorte en un minuto, sin redesplegar. */
function mandarlosTodos(): boolean {
  return serverConfig().canalesEnHtml;
}

/**
 * Solo los canales de la primera pantalla: el HTML llevaba 1,88 MB para pintar ~200.
 * El resto llega por `/api/canales`; los `id` no se mueven (favoritos).
 */
function loJusto(paquete: PaqueteCanales): PaqueteCanales {
  if (mandarlosTodos()) return paquete;

  // El canal preferido viaja siempre: si no, la app abriría con otro y ya no se corregiría.
  const buscado = normalizeChannelName(publicConfig.canalInicial);
  const preferido = paquete.canales.findIndex(
    ([nombre]) => normalizeChannelName(nombre) === buscado,
  );

  return recortarPaquete(
    paquete,
    posicionesIniciales(paquete, { ...QUE_SE_PINTA, ademas: preferido >= 0 ? [preferido] : [] }),
  );
}

/** Lo que depende de datos en vivo, dentro de `<Suspense>` para que el armazón se prerenderice. */
async function Portada() {
  /**
   * Solo el cascarón de un televisor arranca directo en el canal. `headers()` va primero:
   * marca la ruta como dinámica antes de lanzar la descarga de la guía en el build.
   */
  const esTV = esTelevisorUA((await headers()).get("user-agent") ?? "");
  // La tele puede sintonizar en cuanto llega la lista. Solo la sección de cine espera a TMDB.
  const filas = cargarFilas();
  const { paquete } = await paqueteDeCanales();
  return <Dashboard paquete={loJusto(paquete)} catalog={filas} esTV={esTV} />;
}

async function cargarFilas(): Promise<FilaDeTarjetas[]> {
  // Envuelto: si TMDB falla, Inicio se queda con los canales en vez de dar un 500.
  let catalog: CatalogSection[] = [];
  try {
    catalog = await getCatalogSections();
  } catch {
    catalog = [];
  }

  /** A tarjetas en el servidor: todo lo que recibe `Dashboard` viaja en el HTML. */
  return catalog.map((seccion) => ({
    title: seccion.title,
    href: seccion.href,
    tarjetas: seccion.items.map(catalogToCard),
  }));
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="app-shell">
          <EsqueletoSuperior />
          <EsqueletoPortada />
        </div>
      }
    >
      <Portada />
    </Suspense>
  );
}
