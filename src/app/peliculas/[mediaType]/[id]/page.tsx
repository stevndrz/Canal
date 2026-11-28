import { Suspense } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { TitleDetail } from "@/components/catalog/title-detail";
import { EsqueletoFicha } from "@/components/catalog/esqueleto-ficha";
import { FichaNoEncontrada } from "@/components/catalog/ficha-no-encontrada";
import { findCatalogItem, resolveSeason, resolverFicha } from "@/lib/catalog/catalog";
import { fetchSimilar } from "@/lib/catalog/discover";
import type { MediaType } from "@/lib/catalog/types";
import { esTelevisorUA } from "@/lib/dispositivo";
import { numerarServidores, servidoresEmbed } from "@/lib/catalog/providers";
import { servidoresConElTitulo } from "@/lib/catalog/disponibilidad";
import { episodiosEnLatino } from "@/lib/catalog/vimeus";
import { catalogToCard } from "@/lib/media-item";

/**
 * `headers()` (¿es un televisor?) es dinámico: cachearlo serviría el orden de servidores
 * equivocado. Vive dentro del `<Suspense>` para que el armazón se prerenderice.
 */

interface PropsDeFicha {
  params: Promise<{ mediaType: string; id: string }>;
  searchParams: Promise<{ t?: string }>;
}

async function Ficha({ params, searchParams }: PropsDeFicha) {
  const { mediaType, id } = await params;
  if (mediaType !== "movie" && mediaType !== "tv") notFound();

  const item = findCatalogItem(mediaType as MediaType, id);
  if (!item) notFound();

  const { ficha: resolved, encontrada } = await resolverFicha(item);

  // Ni en `catalog.json` ni en TMDB: antes se abría igual, titulada «Sin
  // título» y con un reproductor buscando algo que no existe.
  if (!encontrada) return <FichaNoEncontrada />;

  // La temporada llega por query (?t=2) para que el enlace sea compartible y
  // el botón de retroceso del navegador funcione como se espera.
  const { t } = await searchParams;
  const requested = Number(t);
  const selectedSeason =
    Number.isFinite(requested) && resolved.seasons.includes(requested)
      ? requested
      : (resolved.seasons[0] ?? 1);

  const episodes = mediaType === "tv" ? await resolveSeason(item, selectedSeason) : [];

  // Aquí y no en el cliente: el respaldo de la ficha se elige en el primer
  // render, y corregirlo al hidratar llegaría tarde. Ver `esTelevisorUA`.
  const enTelevisor = esTelevisorUA((await headers()).get("user-agent") ?? "");

  /**
   * Los servidores que tienen el título antes de pintar, para no enseñar el «Not Found»
   * de Vimeus. No cuesta tiempo: va en paralelo con lo que ya se espera.
   */
  const tmdbId = resolved.tmdbId ?? null;

  /**
   * `connection()` antes: lo de abajo mira la hora y la red en cada visita, y no puede
   * ir en el armazón prerenderizado.
   */
  await connection();
  const [servidoresIniciales, recomendados, enLatino] = await Promise.all([
    tmdbId
      ? servidoresConElTitulo(
          servidoresEmbed(
            mediaType as MediaType,
            { tmdbId, season: selectedSeason, episode: 1 },
            enTelevisor,
          ),
        ).then(numerarServidores)
      : Promise.resolve([]),
    tmdbId
      ? fetchSimilar(mediaType as MediaType, tmdbId).then((items) => items.map(catalogToCard))
      : Promise.resolve([]),
    // Qué episodios de esta temporada tiene Vimeus en latino (su API). `null`
    // = no se sabe, y entonces no se marca nada. En paralelo con lo demás.
    mediaType === "tv" && tmdbId ? episodiosEnLatino(tmdbId, selectedSeason) : Promise.resolve(null),
  ]);

  return (
    <TitleDetail
      item={resolved}
      episodes={episodes}
      selectedSeason={selectedSeason}
      enTelevisor={enTelevisor}
      servidoresIniciales={servidoresIniciales}
      recomendados={recomendados}
      enLatino={enLatino}
    />
  );
}

export default function TitlePage(props: PropsDeFicha) {
  return (
    /* El mismo dibujo que `loading.tsx`: barra, portada y marco del vídeo, no
       un negro vacío. Ver `esqueleto-ficha.tsx`. */
    <Suspense fallback={<EsqueletoFicha />}>
      <Ficha {...props} />
    </Suspense>
  );
}
