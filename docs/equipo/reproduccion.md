# Memoria de `reproduccion`

Memoria de los reproductores. La lee el rol `canales`; `native-player.tsx`
también lo toca `catalogo`.

```
src/components/stream-player.tsx       Directo: hls.js / mpegts.js
src/components/fullscreen-player.tsx   Pantalla completa de un canal
src/components/native-player.tsx       <video> nuestro: Nuestras películas, Mi enlace, la sala, «Directo»
src/lib/reproduccion/                  Motor, métricas, Media Session, rescate en la tele
src/lib/teclas-mando.ts                Teclas del mando que llegan sin nombre
```

## Estado actual

- **Motor del directo** (`lib/reproduccion/motor.ts`, con pruebas): reintentos
  y búfer para vivo inestable, `resolverCalidad` / `fijarCalidad` (cambio en
  caliente). Ajustes → calidad Auto/480p/720p/1080p. Antes de «Sin señal»
  prueba `streamUrlBackup`. `GET /api/salud?url=` puntúa una emisión de 0 a 100
  (`sonda-salud.ts`), solo para URLs de la lista.
- **hls.js perezoso** (`cargarHls()`): un `.mp4` no lo descarga. Solo se
  recuerda la descarga que salió bien (`unaVez`); si no baja, se avisa ya y el
  siguiente intento la pide otra vez. El SDK de Google Cast, igual. Las vistas salvo Inicio van con `next/dynamic`
  (`vista-activa.tsx`), y `optimizePackageImports: ["lucide-react"]`.
- **Imagen en imagen** (`lib/imagen-en-imagen.ts`, `hooks/use-imagen-en-imagen.ts`):
  estándar y, si no, WebKit. En el directo, en Inicio, Canales y pantalla
  completa; con la ventanita puesta el shell no desmonta la tarjeta
  (`.live-slot.is-flotando`). En la tele, nunca. En la app instalada de iPhone
  no sale (`pipVetadaPorIOS`): ver trampas.
- **Media Session y Wake Lock** (`use-sesion-de-medios.ts`, lógica pura en
  `lib/reproduccion/sesion-medios.ts`): título, carátula, ±10 s y barra en la
  pantalla de bloqueo. Dentro de una sala la pantalla no se apaga en pausa o
  espera; se suelta a los 20 min sin actividad (`PANTALLA_ENCENDIDA_MS`).
- **Telemetría** (`lib/reproduccion/metricas.ts`): `reproduccion_arranque`,
  `_atasco`, `_fallo` y cinco de la sala (`sala_no_arranco`, `sala_sin_sonido`,
  `sala_desincronia`, `sala_corte`, `sala_sin_conexion`). Freno: el mismo
  evento como mucho cada 30 s y 40 por visita. Sin código de sala, alias ni
  título.
- **Mando en pantalla completa**: ↑↓ zapea; ← → recorre la barra; Atrás
  (`esTeclaAtras`, también el 10009 de Tizen) cierra primero la guía y luego
  sale, con el mismo `salir()` que el botón. La guía interactiva es de
  `epg-guia.md`.
- **Mando en `native-player.tsx`**: ← → ±10 s, ↑↓ volumen, con
  `stopPropagation` para que `useSpatialNav` no mueva el foco a la vez.
  Reproducir/pausar/parar del mando (`accionDeTecla`) con un listener en
  `window`, porque debe ir aunque el foco no haya entrado.
- **La barra de `native-player.tsx`** se esconde a los 3,2 s del último gesto
  (`OCULTAR_CONTROLES_MS`), no del segundo por el que va: así no se escondía
  nunca. En pausa, con un menú abierto, arrastrando o con un error se queda
  (`barraFija`). Los subtítulos bajan cuando no está.
- **Volumen + quita el silencio** en la app de Android (`MainActivity.kt`
  fabrica `AudioVolumeUp`), porque la tele arranca en el canal sin gesto y el
  navegador no deja sonar.

## Decisiones tomadas

- **Modo cine limpio en la app de Android** (`pantallaLimpia` en
  `ficha-reproductor.tsx`, `hooks/use-app-de-android.ts`): sin franja de
  servidores ni «Volver a la ficha», el foco entra solo al iframe y un Atrás
  vuelve a la ficha. Solo ahí, porque Atrás llega siempre (`MainActivity`); en
  Tizen o el navegador de la tele la franja sigue siendo la única salida.
  Cambiar de servidor: el menú «Servidores» del propio Vimeus (con el mando,
  dentro del vídeo) o los nuestros en la ficha.
- **En la tele no hay `backdrop-filter` en ningún sitio** (`globals.css`, «La
  tele, sin desenfoques»).

- **Play y pausa no se registran en Media Session**: el navegador ya los
  ofrece, y un manejador propio sería otra vía por la que un play del sistema
  (el fin de una llamada) arrancaría la película a toda la sala.
- **En una película, ← → busca ±10 s** (la convención de YouTube o Netflix).
  Otro esquema es una decisión de producto.
- **Zapear no abre la guía**: sale el rótulo; la guía, con OK o el botón.
- **El iframe del proveedor no se controla**: ni play, ni volumen, ni tiempo,
  ni sus botones. Su vídeo no se extrae (regla del dueño). Lo que da controles
  propios en el catálogo es la fuente «Directo» (`STREMIO_MANIFESTS`, hoy sin
  poner en Vercel).
- **Imagen en imagen no llega al catálogo**: con `cacheComponents` la ruta se
  oculta y el directo se pausa a propósito. Haría falta subir el reproductor
  al layout raíz.

## Trampas conocidas

- **hls.js y mpegts.js nunca a nivel de módulo**: tocan `self` y tumban la
  página con un 500. `serverExternalPackages` y `next/dynamic({ ssr: false })`,
  las dos.
- **En iPhone la pantalla completa no puede cambiar de vista**: desmonta el
  `<video>` y iOS la cancela.
- **La app instalada en la pantalla de inicio del iPhone no tiene imagen en
  imagen** (WebKit 303885), y `pictureInPictureEnabled` dice que sí.
- **Safari pierde el gesto tras un `await`**: con las dos vías de imagen en
  imagen, WebKit primero y en el mismo turno del toque.
- **iPhone y Ver juntos** (simulado en Chromium, sin iPhone real):
  `play()` sin gesto se rechaza (se reintenta en silencio con `playsinline`
  y sale «Toca para activar el sonido» dentro del reproductor); un salto antes
  de `loadedmetadata` se descarta (se aparca); `seeked` llega ~2,5 s tarde (el
  eco se compara con lo pedido, `esEco`); en segundo plano el socket muere en
  silencio (al volver tras >5 s se rehace la conexión). `video.audioTracks`
  solo existe en Safari.
- **`preventDefault()` no para la propagación**: si un componente atiende
  flechas y hay `useSpatialNav` montado, `stopPropagation`.
- **Un efecto que limpia un temporizador en cada cambio de canal** lo cancela
  sin reponerlo: así se quedaba la guía abierta para siempre. Los
  temporizadores de la guía se limpian solo al desmontar.
- **Una puerta antirrobot (Cloudflare Turnstile) en un iframe atrapa el foco
  del mando** sin salida: ni Atrás llega a la página. Hay que sacarlo con un
  reloj del padre (ver `rescate-en-tele.ts`, en `catalogo.md`).
- **El Chromium de pruebas no trae H.264**: la prueba válida es «pide un
  `.m3u8` / el `<video>` tiene duración», no «se ve».

## Pendientes

- **Del dueño**: activar Web Analytics en Vercel (sin eso `track` no hace
  nada) y comprobar si su plan admite eventos personalizados.
- Confirmar en aparatos reales: la pantalla de bloqueo y los auriculares del
  iPhone, Wake Lock en Safari (con ahorro de batería lo niega), el mando en la
  ficha de una película en Android TV y Tizen, y si las pausas que el dueño ve
  en la app instalada del iPhone son los anuncios del proveedor (comparar con
  Safari).
- Partir `native-player.tsx` (ver `calidad.md`).
