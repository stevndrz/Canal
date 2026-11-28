import type { MetadataRoute } from "next";

/**
 * Para instalarla como app (y empaquetarla para Tizen).
 * Sin service worker a propósito: no hay nada que servir sin conexión.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CanalCasa",
    short_name: "CanalCasa",
    description: "La televisión de casa: canales en vivo, películas y series.",
    lang: "es",
    start_url: "/",
    // `standalone`: en el teléfono conviene ver hora y batería; el reproductor pide pantalla completa.
    display: "standalone",
    orientation: "any",
    // Los dos del mismo negro que el fondo de la app: si difieren, al arrancar
    // se ve un destello del color del sistema antes del primer fotograma.
    background_color: "#000000",
    theme_color: "#000000",
    categories: ["entertainment", "video"],
    icons: [
      // `maskable` además de `any`: sin él, Android recorta el icono en un
      // círculo y se lleva por delante las antenas del televisor.
      { src: "/icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icono-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
