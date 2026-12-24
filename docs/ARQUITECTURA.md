# Arquitectura de CanalCasa

> Si trabajas con el equipo de agentes, empieza por [`EQUIPO.md`](EQUIPO.md).

Este documento explica **dónde vive cada cosa y por qué**, para no tener que
deducirlo leyendo el árbol. Si añades algo y no sabes dónde ponerlo, la
respuesta está aquí; si no está, añádela.

---

## Las tres formas de ver algo

Toda la aplicación se organiza alrededor de tres orígenes de vídeo distintos,
que **no son intercambiables**. Casi cada decisión rara del código se explica
por cuál de los tres se está tocando:

| Origen | Qué es | Cómo se reproduce |
|---|---|---|
| **Canales** | Lista M3U, señal en directo | `stream-player.tsx` con hls.js o mpegts.js |
| **Películas** | Catálogo TMDB | `<iframe>` de un proveedor externo |
| **Mi enlace** | Un enlace que aporta la persona | `native-player.tsx`, un `<video>` nuestro con controles completos |

---

## Árbol

```
src/
├── app/                      Rutas de Next (App Router)
│   ├── layout.tsx            Fuente, metadatos, <html>
│   ├── page.tsx              Inicio. Server Component: descarga M3U y EPG
│   ├── error.tsx             Si algo se rompe. Sin internet lo dice y espera, en vez de recargar
│   ├── peliculas/ · series/ · anime/   Catálogo y ficha de un título
│   ├── api/                  canales, guia, buscar, stream, salud, pusher
│   ├── globals.css           Tokens, restablecimientos, foco, pantallas propias
│   ├── shell.css             El armazón visual y los tokens de color
│   ├── ui.css                Las primitivas de components/ui/
│   └── catalogo.css          Cine y series: portada, búsqueda, ficha
│
├── components/
│   ├── shell/                Cromo común (barra superior)
│   ├── views/                Una pantalla = un archivo
│   ├── media/                Tarjeta y riel, compartidos por todas las pantallas
│   ├── livetv/               La pantalla de Canales y su fila
│   ├── catalog/              Ficha de película, selector de servidor, buscador
│   ├── player/               Controles, rótulo y guía del reproductor
│   ├── stream-player.tsx     Directo (hls.js / mpegts.js)
│   ├── native-player.tsx     Enlace propio (<video> nuestro, audio y subtítulos)
│   └── fullscreen-player.tsx Pantalla completa
│
├── hooks/                    Estado con ciclo de vida (foco, cast, fuentes)
├── lib/                      Lógica pura: sin React, sin DOM, sin red donde se pueda
│   ├── config.ts             ⭐ Configuración pública (la de servidor: config.server.ts)
│   ├── channels.ts           Zapeo, canal de arranque, canales de casa
│   ├── numeracion.ts         El número de cada canal (fijos + bloque por región)
│   ├── categories.ts         A qué categoría pertenece un canal
│   ├── m3u.ts                Descargar e interpretar la lista
│   ├── epg.ts                Guía XMLTV
│   ├── lista-canales.ts      Junta las dos para el HTML y /api/canales
│   ├── copia-en-memoria.ts   Lo descargado: se sirve ya y se renueva después de responder
│   ├── leer-con-tope.ts      Cortar una descarga enorme mientras baja
│   ├── almacen-local.ts      localStorage, al día entre pestañas
│   ├── hay-red.ts            ¿Contesta nuestro servidor? Antes de recargar o culpar a un canal
│   ├── text.ts               Normalizaciones compartidas
│   ├── media-item.ts         Traduce Channel y ResolvedCatalogItem a CardItem
│   ├── reproduccion/         Qué librería reproduce cada enlace
│   ├── catalog/              TMDB, proveedores de iframe, catálogo propio
│   ├── fuente-propia/        Mi enlace: clasificar URLs, leer magnets
│   ├── ver-juntos/           La sala: mensajes, conexión, reloj, historial
│   ├── resolvers/            Contrato de /api/stream (tipos compartidos)
│   ├── parrilla.ts           Las cuentas de la guía en rejilla
│   └── progreso.ts           Por dónde iba cada cosa que se estaba viendo
```

---

## Reglas que sostienen todo esto

### 1. `process.env` solo se lee en `src/lib/config.ts` y `config.server.ts`

Antes lo leían siete archivos con siete criterios distintos para el valor por
defecto, y no había forma de responder de un vistazo a «¿qué se puede
configurar?». Ahora hay dos objetos:

- `publicConfig` (`config.ts`) — lo que el navegador puede ver (`NEXT_PUBLIC_*`)
- `serverConfig()` (`config.server.ts`, con `import "server-only"`) — lo que
  nunca sale del servidor (claves, secretos)

`serverConfig` es una **función** y no un objeto: en el navegador esas claves
están vacías, y un objeto evaluado al importar congelaría ese vacío.

Las variables `NEXT_PUBLIC_*` se escriben **literalmente**, nunca con índice
calculado: Next las sustituye en tiempo de compilación buscando el texto
exacto, así que `process.env[clave]` se quedaría vacío en el navegador.

### 2. Las hojas de estilo, con un reparto claro

- **`shell.css`** — lo que se repite en todas las pantallas: barra, rieles,
  tarjetas, encabezados, rejillas, Canales, teléfono.
- **`globals.css`** — tokens de Tailwind, restablecimientos de elemento,
  sistema de foco, y las pantallas propias (ficha, Mi enlace, ajustes,
  reproductor, buscador, categorías). Importa a las otras tres.
- **`ui.css`** y **`catalogo.css`** — las primitivas de `components/ui/` y
  Cine y series. Sin capa, solo tokens de `shell.css`.

**El orden de capas no es cosmético.** En CSS una regla *sin capa* gana a
cualquier regla *en capa*, pase lo que pase con la especificidad. Tailwind
emite sus utilidades en `@layer utilities`, así que el armazón entra en
`components`, por debajo. Cuando esto se hizo mal, un `button { color: inherit }`
del armazón derrotaba a una utilidad de Tailwind y el botón «Ver ahora» salía
blanco sobre blanco.

Y una vuelta de tuerca: **con `!important` el orden de las capas se invierte**.
Una declaración `!important` sin capa *pierde* ante una `!important` con capa.

### 3. Los reproductores se cargan con `next/dynamic({ ssr: false })`

`hls.js` y `mpegts.js` tocan `self` al importarse. Si llegan al paquete del
servidor, la página entera devuelve un 500 en producción — ya pasó dos veces
(`8c303e7`, `d2542cd`). Dos defensas, y hacen falta las dos:

- `next.config.ts` los marca como `serverExternalPackages`
- los componentes que los usan se importan con `next/dynamic({ ssr: false })`

**No romper ninguna de las dos al mover componentes.**

### 4. Las imágenes de canal van con `<img>`, no con `next/image`

Los logos de una lista IPTV vienen de cientos de dominios distintos.
`next/image` exige declarar cada uno en `remotePatterns` y **lanza una
excepción que tumba la ruta entera** si encuentra uno sin declarar. Ya pasó
con `/peliculas`. Solo TMDB está declarado, porque es un dominio fijo.

### 5. Un solo lenguaje de foco

En un televisor no hay puntero: el realce es lo único que dice dónde estás.

- Con puntero: `:focus-visible`
- Con mando: `:focus` a secas, activado por `data-input="dpad"` que pone
  `useRemoteInput` — un mando no tiene Tab, así que ahí el foco siempre se ve.

Las tarjetas se salen de esa regla y tienen su propio realce en `shell.css`:
crecen y se rodean de blanco, en lugar de dibujar un contorno alrededor del
botón.

---

## Cómo se verifica

```bash
npm run verify     # tipos + estilo + pruebas + compilación
```

Y por separado:

| Comando | Qué atrapa |
|---|---|
| `npm run typecheck` | Errores de tipo |
| `npm run lint` | Reglas de estilo y de hooks |
| `npm run test` | La lógica pura de `src/lib` |
| `npm run build` | Los fallos de SSR, que son los que tumban producción |
| `npm run e2e` | Lo que solo se rompe entre aparatos: Ver juntos con PC, iPhone y tele a la vez |

### Qué se prueba con qué, y por qué

**`vitest` cubre `src/lib`**: funciones sin React, sin red y sin navegador.
Es donde viven las reglas que se rompen en silencio — cambiar una expresión
regular no da error de compilación, y sin prueba te enteras cuando a alguien
se le queda un canal fuera de su categoría.

**Los componentes se verifican con Playwright contra la app de verdad.**
Montar React en jsdom pone a prueba el montaje, no el producto: no habría
detectado ninguno de los fallos reales de este proyecto (la rueda del ratón
muerta por `overflow-x`, el foco atrapado en la barra, el botón blanco sobre
blanco). La comprobación mínima recorre las siete pantallas a 1920 y a 390
buscando botones sin nombre, objetivos táctiles por debajo de 44px,
desbordamiento horizontal y encabezados tapados por la barra fija.

**`npm run e2e` son esas pruebas de Playwright, guardadas en `e2e/`.** Cada
aparato es un contexto de navegador con su propio `localStorage`. Pusher es de
mentira (`e2e/pusher-falso.ts`) pero comprueba la firma de `/api/pusher/auth`
con el secreto, igual que el de verdad; la lista M3U, el «bucket» de películas y
un TMDB de mentira los sirve `e2e/servidor.mjs`, que además compila la app con las variables de
prueba. Lo que **no** cubren: HLS y H.264 (el Chromium de pruebas no los trae;
la película de prueba es WebM) y el bloqueo de sonido del iPhone. En el CI,
las pruebas de cómo se ve Mi enlace corren además con **WebKit**, el motor de
Safari (proyecto `safari`; a mano, `CANALCASA_SAFARI=1 npm run e2e`): pinta
como el iPhone, pero no es iOS.

Dos avisos: se lanza con el servidor de desarrollo **parado** (compila, y un
build con `next dev` encendido rompe `.next`), y deja en `.next` una compilación
con claves de mentira: vuelve a compilar antes de un `npm start` a mano.

### Una trampa conocida de Turbopack

Lanzar `npm run build` con `npm run dev` en marcha deja `.next` en un estado
en el que el servidor de desarrollo **sigue sirviendo la hoja de estilo
anterior**. Si una medición sale rara, comprueba primero que la clase existe
en lo que se está sirviendo:

```bash
CSS=$(curl -s localhost:3000 | grep -oP '/_next/static/[^"]+\.css' | head -1)
curl -s "localhost:3000$CSS" | grep -c nombre-de-la-clase
```

Si da 0: matar el servidor, `rm -rf .next` y volver a arrancar.

---

## Qué guarda cada aparato

No hay base de datos: el estado de la familia vive en `localStorage`, por
aparato. Las claves empiezan por `canalcasa:`. Las principales:

| Clave | Qué guarda |
|---|---|
| `canalcasa:ajustes` | Ajustes de reproducción |
| `canalcasa:ultimo` | Último canal visto, con su nombre para verificarlo |
| `canalcasa:caidos` | Canales que dejaron de responder (`canales-caidos.ts`) |
| `canalcasa:favoritos` · `canalcasa:recientes` · `canalcasa:fuentes` | Favoritos, historial y «Mi enlace». `canalcasa:favorites` y `canalcasa:recents` se conservan como copia (`use-canales-guardados.ts`) |
| `canalcasa:progreso` · `canalcasa:continuar` · `canalcasa:episodios-vistos` | Por dónde iba cada título |
| `canalcasa:watchlist` · `canalcasa:watchlist-tarjetas` | «Mi lista» y la tarjeta de cada título (`mi-lista.ts`) |
| `canalcasa:juntos-*` · `canalcasa:ver-juntos` | Perfil, historial y última sala de «Ver juntos» |

Los favoritos se identifican por nombre normalizado + país (`canal7.gt`), no
por posición ni por URL, para sobrevivir a que la lista se reordene
(`claves-canal.ts`). Lo que debe verse igual en todos los aparatos no va aquí:
va por configuración (`NEXT_PUBLIC_CANALES_CASA`).

---

## Rutas de `api/`

| Ruta | Para qué |
|---|---|
| `/api/canales` | La lista completa. El HTML de la portada solo lleva ~200 canales; el resto llega por aquí con `s-maxage=300` en el borde. El `id` de cada canal no cambia (ver `canales-empaquetados.ts`) |
| `/api/guia` | La programación de los canales en pantalla, para la parrilla: no puede viajar en `Channel` |
| `/api/buscar` · `/api/stream` | Búsqueda en TMDB y servidores de un título, sin sacar la credencial al navegador |
| `/api/pusher/auth` | Firma la entrada a una sala de «Ver juntos» con `PUSHER_SECRET` |
| `/api/salud?url=` | Puntuación 0–100 de una emisión (`sonda-salud.ts`) |

---

## Reproducción de canales

`stream-player.tsx` reproduce las URLs del M3U directamente, sin proxy:

- HLS (`.m3u8` o sin extensión) → hls.js; en Safari, reproducción nativa.
- MPEG-TS / FLV (`.ts`, `.flv`) → mpegts.js.
- `.mp4`, `.webm`, `.mkv`, `.mov` → `<video>` nativo.

Si un canal concreto no carga, lo normal es que la fuente no permita CORS.

### Mando en pantalla completa (`fullscreen-player.tsx`)

| Tecla | Acción |
|---|---|
| `↑` `↓` y los botones de canal | Canal anterior / siguiente |
| `←` `→` | Mover el foco por la barra de controles |
| `Enter` / OK | Abrir o cerrar la guía (salvo sobre un botón enfocado) |
| `Espacio` / `K`, reproducir, parar | Play / pausa |
| `M` | Silenciar |
| Info | Rótulo del canal; segunda pulsación, la guía |
| Cualquier otra | Despertar los controles |

Las teclas del mando que llegan sin nombre (Tizen 4 y 5) se traducen en
`teclas-mando.ts`. Las que fabrica la app de Android (Atrás, Volumen +) llegan
lanzadas en `window` y se relanzan desde el foco en `teclas-de-android.ts`. Fuera del reproductor manda `use-spatial-nav.ts`: las
flechas mueven el foco y `Escape`, `GoBack`, `BrowserBack` o los códigos 10009
(Tizen) y 461 (webOS) vuelven atrás.

Para un atajo nuevo, un `case` en el `switch (event.key)` de `onKeyDown` que
termine en `return`: el `default` del segundo `switch` llama a `wake()`.

---

## Añadir un campo a `Channel`

Mejor no (regla de `AGENTS.md`): la lista se serializa en el HTML y un campo de
treinta caracteres son cientos de KB más que descargar e interpretar en un
televisor barato. Ya se retiraron cuatro (`description`, `logoText`,
`isFavorite`, `isLive`). Si es inevitable:

1. Añádelo en `src/lib/types.ts` (`ParsedChannel` se deriva solo).
2. Rellénalo en `parseM3uChannels` (`src/lib/m3u.ts`).
3. Si puede faltar, opcional y **omitiendo la clave**: React serializa
   `undefined` como el texto `"$undefined"`.

---

## Enlaces directos sin anuncios (`STREMIO_MANIFESTS`)

Los servidores de la ficha son iframes de terceros: su reproductor y sus
anuncios, intocables desde fuera. Un addon de Stremio, dada una película por su
id de IMDB, responde con enlaces en JSON; si alguno es `.mp4`/`.m3u8` directo,
se reproduce en nuestro `<video>` y aparece en la ficha como «Directo · …».

```bash
STREMIO_MANIFESTS="https://addon-uno.example,https://addon-dos.example"
```

La URL es la del addon con su configuración, con o sin `/manifest.json` detrás
(la que se copia de Stremio lo lleva). La app pide `{base}/stream/movie/tt….json` desde el servidor
(`/api/stream`), así que los addons que bloquean IPs de centro de datos fallan
también en Vercel. `src/lib/resolvers/stremio.ts` descarta todo lo que no sea
http(s) directo, y la mayoría de addons devuelven torrents: sin un *debrid*
configurado en la URL, la lista llega vacía sin avisar. Para comprobarlo con
los mismos filtros que la app:

```bash
npm run addon -- https://tu-addon.example/con-su-configuracion
```

---

## Configuración

Todas las variables, con para qué y dónde se leen, están en el
[README](../README.md#variables-de-entorno).

> ✅ **El token de TMDB que hubo escrito en el código estuvo comprometido y ya
> se rotó** (31-ago-2026): regenerado en themoviedb.org y cargado en Vercel
> como `TMDB_API_KEY`. El token viejo sigue legible en el historial de Git —
> reescribir el historial no lo habría desactivado, por eso la solución fue
> rotarlo, no borrarlo del pasado.
>
> Ya no hay ningún token de reserva en el código: `config.server.ts` lo explica
> y la app funciona sin él (los canales en vivo no dependen de TMDB).
