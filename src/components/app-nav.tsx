import type { ComponentType, SVGProps } from "react";
import { Clapperboard, House, Link2, MonitorPlay, Search, Settings, Tv } from "lucide-react";
import { IconoPokebola } from "@/components/icono-pokebola";
import type { ViewId } from "@/lib/types";

/**
 * El modelo de navegación (la barra está en `shell/top-nav.tsx`).
 * Películas y Series es una ruta (`link`) y no una `view`: rehacerla no aportaba nada.
 */
/** Un icono de Lucide o uno propio con su mismo trazo (la Pokébola de Anime). */
type IconoNav = ComponentType<SVGProps<SVGSVGElement>>;

interface ViewNavItem {
  kind: "view";
  key: ViewId;
  label: string;
  Icon: IconoNav;
}
interface LinkNavItem {
  kind: "link";
  key: string;
  href: string;
  label: string;
  Icon: IconoNav;
}
export type NavItem = ViewNavItem | LinkNavItem;

export const NAV_ITEMS: NavItem[] = [
  { kind: "view", key: "home", label: "Inicio", Icon: House },
  { kind: "view", key: "canales", label: "Canales", Icon: Tv },
  /* Tres secciones de catálogo y no una «Cine y series»: se busca distinto
     una película, una serie y un anime. Ver `lib/catalog/secciones.ts`. */
  { kind: "link", key: "peliculas", href: "/peliculas", label: "Películas", Icon: Clapperboard },
  { kind: "link", key: "series", href: "/series", label: "Series", Icon: MonitorPlay },
  { kind: "link", key: "anime", href: "/anime", label: "Anime", Icon: IconoPokebola },
  { kind: "view", key: "fuente", label: "Mi enlace", Icon: Link2 },
  { kind: "view", key: "buscar", label: "Buscar", Icon: Search },
  { kind: "view", key: "ajustes", label: "Ajustes", Icon: Settings },
];

/**
 * Destinos de la barra del teléfono: siete no caben con etiqueta en 393px, así que
 * cinco a la vista y el resto en «Más». Ninguno puede faltar: arriba no hay barra.
 */
export const MOBILE_PRIMARY_KEYS: NavItem["key"][] = [
  "home",
  "canales",
  "peliculas",
  "series",
  "anime",
];

export const MOBILE_OVERFLOW_KEYS: NavItem["key"][] = NAV_ITEMS.map((item) => item.key).filter(
  (key) => !MOBILE_PRIMARY_KEYS.includes(key),
);
