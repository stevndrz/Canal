# Memoria de `diseno`

Las reglas están en `.claude/agents/diseno.md`. Aquí, lo que hay que saber
para seguir.

```
src/app/shell.css     El armazón y los tokens de color
src/app/globals.css   Tokens de Tailwind, restablecimientos, foco, pantallas propias
```

**Soy el único que edita esos dos.** Puedo tocar `className` en cualquier
componente, pero no su lógica.

## Estado actual

- **Paleta «cine de noche»**: fondo `#0b0b0d`, grises neutros, acento blanco
  (`--acento: #f5f5f7`, tinta oscura encima). El rojo (#ff3b30) solo para «en
  vivo» y fallos.
- **Inter** en toda la app, por `next/font` (se sirve desde el propio
  dominio).
- **Escala de texto**: ocho tokens `--texto-2xs` … `--texto-3xl` en
  `shell.css`; Tailwind apunta a los mismos desde `@theme`. En la tele,
  `data-pantalla="tv"` (lo pone `tamano-texto.ts` en `<head>` antes del primer
  pintado) cambia la base a `vw`. Ajustes → Tamaño del texto multiplica con
  `--escala-texto`. `prefers-contrast: more` y `forced-colors` atendidos.
- **Teles viejas** (Tizen 5 = Chromium 63; webOS 4 = Chromium 53):
  `browserslist: chrome >= 53`, `@csstools/postcss-cascade-layers` aplana las
  capas, `scripts/postcss-respaldo-tv.cjs` da valores fijos a
  `clamp/min/max` dentro de `@supports not (clamp)`, y `compat-tv.ts` pone
  `globalThis` en `<head>` con red de seguridad. En la tele el fondo ambiental
  se apaga y el cristal es opaco (el `blur()` era lo caro).
- **Barra**: palabras hasta 1024 px (≤1279 sin reloj salvo en la tele, ≤1023
  iconos; con texto «Enorme», iconos hasta 1365). Casi opaca al hacer scroll
  (97 %): el desenfoque no existe en muchas teles ni en Chromium sin GPU.
- **Canales**: el directo en franja (`.live-slot.is-franja`); desde 900 px una
  miniatura con el rótulo al lado, en el teléfono un mini reproductor. Es una
  clase en el mismo `div`: `LiveCard` no se desmonta.
- **Reproductor en vivo** al estilo Apple TV (`player/controles-vivo.tsx`,
  rótulo en `player/info-vivo.tsx`, el mismo en Inicio y pantalla completa).
- **Héroe de Cine y series «cartelera»** (referencia del dueño): antetítulo
  `DESTACADO · año · tipo`, título sin logo en Bebas Neue mayúsculas
  (`--font-cartel`, solo ahí, `preload: false`), «Más info» con palabra,
  Mi lista/tráiler en círculo y los puntos al extremo derecho de la fila
  (centrados debajo en el teléfono). Velo lateral sumado al vertical en el
  mismo `.hero::after`.
- **Primera fila del catálogo apaisada** (`MediaRail apaisado`, `.poster-frame.is-apaisada`):
  arte 16:9 en `w780`, título DEBAJO (no encima como en la referencia),
  2/3/4/5 por pantalla (4 en la tele). Las demás filas siguen en cartel.
  Va pegada al héroe, ANTES del título y los filtros (`CatalogSearch.destacada`);
  sin margen negativo: el héroe acaba en sus botones y la fila los tapaba.
  «Seguir viendo» y «Mi lista» quedan bajo los filtros.
- **Ficha** (≥ 900 px): arte casi a pantalla completa con velo lateral, texto
  abajo a la izquierda, acciones en círculos de cristal. Título con talla por
  largo (`largo-titulo.ts`), sin medir en el cliente.
- **Mi enlace**: la familia `.cine-*`, al final de `globals.css` y sin capa.
  Cinco estados (vacío, eligiendo, esperando, viendo, pausa), cada uno con un
  solo `.cine-boton-principal`; lo demás en `.cine-boton-texto` y en la fila
  `.cine-secundarias`. `.cine-portada.is-vacia` empieza arriba.
- **Un `<h1>` por pantalla** (`EncabezadoSeccion talla="pagina"`; Inicio lleva
  uno solo para el lector de pantalla).
- **Ajustes** en dos columnas desde 1320 px (no en la tele).

## Decisiones tomadas

- **El foco es el protagonista**: crece 6 %, borde blanco, sombra. Las
  tarjetas tienen su propio realce en `shell.css`.
- **El texto va debajo de la imagen**, nunca encima.
- **Las imágenes se disuelven con `mask-image`**, no se cortan.
- **Cromo translúcido** con desenfoque donde lo hay; donde no (tele), opaco.
- **Un solo `--margen`** para toda la app.
- **Colores solo de los tokens de `shell.css`.** Solo `backdrop-filter` sin
  prefijo, y nada nuevo de `backdrop-filter` encima de vídeo.
- **Animaciones solo de opacidad** en lo que tenga barras fijas o esqueletos.
- **Cine y series**: hasta cinco destacados, **elegidos a mano**; los puntos
  van al final de la fila de «Ver ahora» (debajo, ↓ se saltaba el buscador).
  Logo del título de TMDB solo en español o sin idioma.
- **Buscar** sigue el Figma Make del dueño, sin copiar lo que la app no sabe
  hacer (buscar por actor, filtros de año, «Sorpréndeme»). Teclado en
  pantalla solo con `data-input="dpad"`.
- **«Casa» centrado** y el vídeo del proveedor que la ficha carga solo (con
  sus anuncios) son decisiones del dueño.
- **No `inlineCss`** para las teles viejas: funcionaba, pero el HTML de Inicio
  pasaba de 21 a 124 KB gzip para todos.

## Trampas conocidas

- **`overflow-x: hidden` en un elemento de nivel superior se propaga al
  viewport** y mata la rueda del ratón. Usar `clip`.
- **Un ancestro con `transform` rompe `position: fixed`** en sus
  descendientes: una animación con `translateY` dejó las barras del móvil a
  5.500 px.
- **`-webkit-tap-highlight-color`** pinta un cuadrado sobre una píldora: ya
  está en `transparent`.
- **Contar los hijos antes de escribir una rejilla**: ya pasó declarar dos
  columnas para tres hijos.
- **Una regla sin capa gana a cualquiera en capa**; con `!important` el orden
  se invierte.
- **Apilado**: `.screen` tiene `z-index: 1`, por eso `.cine { z-index: auto }`
  (si no, hojas y escenario quedan bajo la barra del móvil). `.cine-portada`
  lleva `isolation: isolate` y pasa a `auto` con `.con-inmersivo`, o la barra
  le gana al reproductor.
- **`:has()` no existe en las teles** (llegan a Chromium 76). En el iPhone sí.
- **Chromium 53 no tiene CSS Grid** (llega en 57) y los rieles son grid.
- **`gap` en flex vale cero hasta Chromium 84**: margen o `data-sin-gap`.
- **Lightning CSS fusiona dos reglas seguidas con las mismas declaraciones** y
  se come la copia de respaldo: todo respaldo va en `@supports`. Y ya separa
  solo las listas con `:focus-visible`.
- **Un guion `async` en `<head>` no espera a las hojas de estilo**; uno en
  línea sí. Por eso `compat-tv.ts` es en línea.
- **`normalizeChannelName` con `\p{…}` compilado para Chromium < 64** colgaba
  la tele: un `RegExp` por módulo y atajo ASCII.
- **Un degradado con `border-bottom: transparent`** pinta una raya de 1 px: la
  línea va con `box-shadow`.
- **`focus({ focusVisible: false })` no evita el anillo en Chrome**: en PC no
  se autoenfoca nada al cargar.
- **El foco global `[data-nav]:focus`** pinta un `outline` cuadrado: las
  piezas `.cine-*` lo anulan con una regla más específica.
- **El `<img>` de un logo va `position: absolute`**: uno de 1000 px empujaba
  el alto de la caja.
- **iPhone**: cualquier cosa que sobresalga por la derecha agranda el
  viewport aunque `html` tenga `overflow-x: clip`, y las barras fijas se van.
  `use-viewport-visible.ts` solo corrige alrededor del teclado, nunca con la
  página rebotando (`estaRebotando`); `html { overscroll-behavior-y: none }`
  en el teléfono.
- **Los mínimos de la escala no son gratis**: subir 1 px el mínimo del móvil
  cortaba «Cine y series» en la barra. Medir siempre a 390 px.
- **`MediaRail` pone su propio `padding-left`**: dentro de `.livetv-shell` o
  `.ficha-cuerpo` queda un `--margen` más metido.
- **Con el mando, la fila con foco puede quedar bajo la barra fija**:
  `corregirBajoLaBarra` en `use-spatial-nav.ts`.
- **`next dev` sobre `/mnt/c` (WSL)** a veces no recoge cambios: borrar
  `.next` y arrancar en frío antes de sospechar del CSS.

## Pendientes


- Confirmar en un iPhone real que las barras ya no se corren al tirar de la
  página ni al cerrar el teclado. Si vuelve a pasar con el teclado, quitar la
  corrección del todo.
- Si la tele de casa es una LG de 2019 (Chromium 53, sin Grid): probar en
  ella y probablemente subir el suelo a 2020.
- En Chromium 63, el texto del héroe de Cine y series va pegado al borde
  izquierdo.
- El número marcado tapa los botones de arriba a la derecha 1,5 s en
  pantalla completa; valorar bajarlo.
- Probar en una tele de verdad el héroe con varios destacados y el logo con
  TMDB real.
- Mi enlace: el gusto lo decide el dueño en su teléfono; falta su visto bueno
  y probar en el iPhone y la tele.
