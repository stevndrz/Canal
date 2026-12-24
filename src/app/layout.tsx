import type { Metadata, Viewport } from "next";
import { Bebas_Neue, Inter, JetBrains_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { SoporteHuecos } from "@/components/soporte-huecos";
import { GUION_ARRANQUE_PANTALLA } from "@/lib/tamano-texto";
import { GUION_COMPATIBILIDAD } from "@/lib/compat-tv";
import "./globals.css";

/**
 * Inter, la del diseño de Figma. `next/font` la sirve desde el propio dominio
 * (sin `@font-face` solo se vería donde ya esté instalada).
 */
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

/**
 * Letra de cartel: SOLO el título del héroe de Cine y series cuando TMDB no
 * trae logo. Estrecha y alta, como un cartel de cine; un solo peso (~12 KB).
 * `preload: false`: no se pide en Inicio ni en Canales, donde no se usa.
 */
const bebasNeue = Bebas_Neue({
  weight: "400",
  subsets: ["latin", "latin-ext"],
  display: "swap",
  preload: false,
  variable: "--font-cartel",
});

/** Tipografía de instrumento: solo números y etiquetas de estado del reproductor. */
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  title: "CanalCasa",
  description: "TV en vivo en casa: televisor, tablet o teléfono.",
  // Añadida a la pantalla de inicio de un iPhone, la app abre sin la barra de
  // Safari. Sin esto se pierden 120px de alto y la barra inferior queda tapada.
  appleWebApp: {
    capable: true,
    title: "CanalCasa",
    statusBarStyle: "black-translucent",
  },
  // Safari en iPhone subrayaba «Guatemala» y hasta «Casa» como si fueran enlaces.
  formatDetection: {
    telephone: false,
    date: false,
    address: false,
    email: false,
  },
};

/** El zoom se queda: un mando no pellizca, y en el teléfono hay quien lo necesita para leer. */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b0b0d",
  colorScheme: "dark",
  /** Sin `cover`, `env(safe-area-inset-*)` vale 0 en iOS y la barra queda bajo el indicador de inicio. */
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // `suppressHydrationWarning`: el guion de abajo añade `data-pantalla` y
    // `data-texto` antes de que React hidrate, y es a propósito.
    <html
      lang="es"
      data-input="pointer"
      className={`${inter.variable} ${jetbrainsMono.variable} ${bebasNeue.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Primero de todo: sin `globalThis` no corre ningún archivo de JS en
            las teles de 2019. Ver `compat-tv.ts`. */}
        <script dangerouslySetInnerHTML={{ __html: GUION_COMPATIBILIDAD }} />
        {/* Televisor y tamaño de texto, antes del primer pintado. Ver
            `tamano-texto.ts`. */}
        <script dangerouslySetInnerHTML={{ __html: GUION_ARRANQUE_PANTALLA }} />
      </head>
      <body>
        {/* Antes que nada: en los navegadores de televisor el `gap` de flexbox
            no existe y todos los huecos de la app valen cero. Ver
            `soporte-gap.ts`. No pinta nada. */}
        <SoporteHuecos />
        {children}
        {/* Web Vitals de campo + los eventos de `reproduccion/metricas.ts`. Vercel las
            sirve desde el edge de forma diferida: no compiten con el arranque. */}
        <SpeedInsights />
        <Analytics />
      </body>
    </html>
  );
}
