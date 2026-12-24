# Memoria de `calidad`

Las reglas están en `.claude/agents/calidad.md`. Aquí va lo que hay que saber
para seguir. Zona: todo el repo, **solo cambios que no alteran
comportamiento**; si un refactor exige cambiar lo que la app hace, va a su
dueño.

## Estado actual

- **Pruebas**: `vitest` para `src/lib` y `scripts/` (`npm test`); Playwright
  en `e2e/` (`npm run e2e`), con un Pusher de mentira que comprueba la firma
  (`e2e/pusher-falso.ts`), un servidor de M3U y «R2» de prueba
  (`e2e/servidor.mjs`, puerto 3210) y un TMDB de mentira (`e2e/tmdb-falso.mjs`).
  Además de Ver juntos y Mi enlace cubren lo que se rompe **cuando algo falla**:
  `red-que-falla`, `canal-que-falla`, `guia-que-falla`, `lo-guardado` (dos
  pestañas, «Mi lista»), `catalogo`, `controles-pelicula` y `atras-android`.
- **WebKit**: proyecto `safari` de `playwright.config.ts`, solo
  `nuestras-peliculas.spec.ts`. Corre en el CI o con `CANALCASA_SAFARI=1`.
  Las sesiones en la nube no traen WebKit: ahí solo cuenta el trabajo
  `navegador` del CI.
- **Lint**: `no-unused-vars` en error; `no-img-element` apagada una vez en
  `eslint.config.mjs` (regla 4 de ARQUITECTURA). Sale sin avisos.
- **`npm audit`** en cero, también las herramientas. El CI compila sin secretos,
  a propósito.
- **Node 26 en el CI y en producción**: la decide `engines` en `package.json`
  (Vercel coge la más nueva que admita). `guia.yml` y `revisar-fuentes.yml`
  siguen en la 22, que caduca en **abril de 2027**: el primero corre código de
  iptv-org que solo se puede probar lanzándolo, y eso reescribe `guia`.
- Tamaño de los archivos grandes hoy (2026-12-24): `native-player.tsx` 1.251
  líneas, `stream-player.tsx` 735, `dashboard.tsx` 608,
  `fullscreen-player.tsx` 412, `epg.ts` 385, `m3u.ts` 279.
- **README** (2026-11-28) para desarrolladores: tiene la única tabla de
  variables (las que leen `config.ts` y `config.server.ts`); el detalle está en
  `ARQUITECTURA.md`. Si añades una variable, va ahí.
- **Comentarios cortos** (2026-11-28): en `src/` y `scripts/` los de más de
  dos líneas quedaron en 1-2 con el porqué. Para comprobar que un cambio es
  solo de comentarios se comparó, archivo por archivo, la secuencia de tokens
  del parser de TypeScript sin comentarios. Los de 1-2 líneas no se revisaron.
- Última limpieza grande de código muerto: 2026-11-22 (`lib/telemetria.ts`,
  funciones sin llamador, ~270 líneas de CSS sin clase viva).

## Decisiones tomadas

- **No estimar hotspots: pedir la lista real del panel de CodeScene.** Una
  estimación casera (tamaño × cambios) apostó por `title-detail.tsx`; era
  `epg.ts`, con 157 líneas. Lo que hunde la nota es el *Bumpy Road*.
- **Un refactor por commit** y `npm run verify` después de cada extracción.
- **Capturar qué pinta una pantalla antes de tocarla** y comprobar después
  que sale lo mismo.
- **jsdom no**: componentes con Playwright contra la app real.
- **`conexion.ts` sin prueba unitaria**: importa `pusher-js` en diferido y lo
  que importa (el comportamiento entre aparatos) ya lo cubre `e2e/`.
- Una prueba de `nuestras-peliculas.spec.ts` que reproduzca vídeo lleva «al
  reproducir» en el título: WebKit la salta (la película de prueba es WebM).

## Trampas conocidas

- **Clases armadas en tiempo de ejecución** (`` `is-${x}` ``): antes de dar
  una clase CSS por muerta, buscar también las plantillas. `is-vivo`,
  `is-pausa`… parecían huérfanas y no lo eran.
- **El detector casero de exports sin usar** da ~100 falsos positivos (tipos
  que solo usa su archivo). Filtrar por funciones y constantes que solo
  aparecen en su declaración o en sus pruebas.
- **`globals.css` acumula selectores duplicados** de rediseños sin
  coordinar (pasó con `.player-bar.is-fullscreen .player-btn`): la segunda
  declaración gana y la primera miente. Buscar repetidos antes de fiarse de
  una lectura de arriba abajo.
- **Antes de tocar un hallazgo, `git diff origin/main`**: otra sesión puede
  haberlo arreglado ya.
- **Un clic justo al cargar se pierde**: el HTML del servidor se ve antes de que
  React lo atienda, y la prueba falla una de cada varias.
  `pulsarCuandoResponda` (`e2e/aparatos.ts`) espera a que responda.
- **`<Activity>` deja la pantalla anterior en el DOM**, oculta: en las pruebas,
  `.filter({ visible: true })`.
- **Una prueba nueva se corre también contra el código de antes**, y tiene que
  fallar por el motivo que se arregla. La primera de `guia-que-falla` fallaba
  igual con el arreglo y sin él: buscaba un botón que sin guía no sale.
- **Pruebas que comparten contexto**: la app recuerda la sala y vuelve a ella
  al abrir (`haySalaReciente`). Si una prueba abre `/?sala=…` en el mismo
  contexto donde otro aparato ya entró, falla una de cada cuatro. Cada caso,
  en un aparato aparte.
- **Chromium de las sesiones en la nube**: si existe `/opt/pw-browsers/chromium`
  (y no es el CI) se usa ese; `CANALCASA_CHROMIUM` apunta a otro. Sin eso, al
  subir `@playwright/test` la suite entera falla con «Executable doesn't exist».
- **Los `.cmd` de Windows** (`scripts/peliculas/sincronizar/cmd.test.mjs`):
  ninguno lanza `node` a secas (usan `buscar-node.cmd`), todos en CRLF y solo
  ASCII. Aquí no hay `cmd.exe`: lo demás queda sin probar.
- **En un PC nuevo falta el Chromium de Playwright**: `npx playwright install
  chromium` antes del primer `npm run e2e` (lo dice el README).
- **WebKit no es un iPhone**: mismo motor de pintado, sin iOS. Quedan fuera
  el bloqueo de sonido, la barra de Safari y la zona segura real.
- **Hay un token viejo de TMDB en el historial de Git.** Ya se rotó
  (ver `docs/SEGURIDAD.md`); no lo copies a ningún sitio.

## Pendientes

Por orden de retorno:

1. `stream-player.tsx` y `fullscreen-player.tsx` marcan *Large Method*: sacar
   controles y Cast a sus piezas.
2. Extraer los hooks de `dashboard.tsx` (`useSintonizador`,
   `useNavegacionVistas`, `useAjustes`): es el archivo que más se toca.
3. Partir `native-player.tsx`.
4. Unificar la clasificación de URLs de vídeo: `claseDeEmision`
   (`lib/reproduccion/motor.ts`), `claseDeUrl` (`lib/fuente-propia/url.ts`) y
   `detectKind` (`native-player.tsx`) hacen lo mismo con firmas distintas.
5. `m3u.ts`: separar descargar de interpretar.
6. Volver a pedir la lista de CodeScene (la última es de agosto; `epg.ts` se
   refactorizó y no se ha vuelto a medir) y activar su integración de PRs.
