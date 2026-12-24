# Memoria de `canales`

Las reglas están en `.claude/agents/canales.md`. Esta es la memoria de la
lista, la pantalla de Canales y la numeración. Lo de los reproductores está en
`reproduccion.md` y lo de la guía en `epg-guia.md`.

```
src/components/livetv/ · live-card.tsx · stream-player.tsx · fullscreen-player.tsx · player/
src/lib/m3u.ts · lista-canales.ts · epg.ts · channels.ts · categories.ts · numeracion.ts
src/lib/reproduccion/ · describir-canal.ts · fuentes-oficiales.ts · canales-caidos.ts
src/hooks/use-canales-guardados.ts · use-salud-del-canal.ts
```

**No toco:** `peliculas/`, `lib/catalog/`, `components/catalog/`, ni el CSS.

## Estado actual

- **Lista por defecto**: un gist público (`M3U_POR_DEFECTO` en
  `config.server.ts`, sin hash de revisión para que lo que edite el dueño
  llegue). ~4.816 canales; el HTML lleva un recorte de ~200
  (`CANALES_EN_HTML=todos` lo desactiva).
- **Casa**: «Canal 3, Canal 7, TN23, Guatevision» (`NEXT_PUBLIC_CANALES_CASA`,
  sin poner en Vercel). La fila usa `--casa-n` (`fila-casa.tsx`).
- **«Todo»**: tras Mis canales y Vistos hace poco van `TEMAS_DESTACADOS`
  (Películas y series, Deportes, Noticias…) y debajo las regiones. El orden
  es `ordenarFichas`: casa, luego `CHANNEL_PRIORITY`.
- **Numeración** (`numeracion.ts`, aprobada 2026-10-08): fijos
  `FIJOS_DE_GUATEMALA` (Canal 3 = 3, Canal 7 = 7, TN23 = 23, Guatevisión =
  25) y un bloque por región (`INICIO_DE_BLOQUE`: Guatemala desde 30,
  Centroamérica 100, México 300, Caribe 500, Sudamérica 1000, España 2000,
  EE. UU. 3000, resto 5000, sin país 9000). Dentro de cada bloque, por nombre.
  Marcado hasta 4 cifras (`MAX_DIGITOS`). 0 números repetidos (antes 885).
- **Canal 3, 7 y TN23**: la URL de la lista se pisa con la oficial de Chapin
  TV por `tvg-id` (`lib/fuentes-oficiales.ts`, al final de
  `parseM3uChannels`). Responde 200 desde fuera de Guatemala, sin token.
- **Canal 3 y 7 vienen anamórficos** (720×480, contenido 16:9 apretado):
  `ensancheDeImagen` + `scaleX(32/27)` en el `<video>`, solo si la URL es de
  Chapin TV **y** la imagen mide 3:2.
- **Duplicados** de la M3U se fusionan en `streamUrlBackup`; el reproductor
  lo prueba antes de «Sin señal».
- **Arranque**: `/api/canales` se pide a los 3 s en la tele y a los 1,2 s en
  lo demás (`lib/arranque-lista.ts`); ya mismo si el último canal no venía en
  el recorte o si se entra en Canales o Buscar.
- **Vista de arranque**: en el cascarón de una tele (`esTelevisorUA`, decidido
  en el servidor y pasado como prop `esTV`) arranca en el canal a pantalla
  completa; en un navegador, Inicio. `?vista=` manda sobre las dos; una que no
  existe se ignora (`vista-de-la-url.ts`).
- **Favoritos, recientes y último canal** van por clave estable
  `nombre-normalizado.país` (`claves-canal.ts`, `use-canales-guardados.ts`).
  Se leen siempre de `localStorage` (`almacen-local.ts`): con una copia por
  pestaña, marcar un canal en una borraba el favorito recién puesto en la otra.
- **Canales caídos** (`canales-caidos.ts`, `use-salud-del-canal.ts`): aprenden la
  tarjeta de Inicio y la pantalla completa, que es donde se ve casi todo en la
  tele. Un fallo solo cuenta si hay internet (`hay-red.ts`), y el canal que suena
  no se mueve de sitio aunque falle.
- **Clasificar y ordenar la lista** (`indexarCanales`) es lo caro: se hace una
  vez por lista en `dashboard.tsx` y lo comparten el zapeo y Canales.
- **Nada para adultos** (`paraAdultos` en `m3u.ts`): por nombre y grupo, sin
  tildes.
- **Revisiones semanales** (lunes, GitHub Actions): `scripts/revisar-lista.mjs`
  deja un issue «Lista M3U: canales caídos» y un borrador `lista-limpia.m3u`
  sin los caídos dos semanas seguidas; `scripts/revisar-fuentes.mjs` vigila
  las fuentes oficiales, los dominios de cine y la guía diaria.

## Decisiones tomadas

- **Cada campo de `Channel` viaja 7.822 veces.** Si se puede calcular en el
  cliente, se calcula ahí; si es constante, no se manda; si puede faltar, se
  omite la clave (React serializa `undefined` como `"$undefined"`: eran 700 KB).
- **Logos con `<img>`**, no `next/image`: vienen de cientos de dominios.
- **Elegir un canal no salta a pantalla completa**: sube arriba y lo pone en
  emisión ahí. Decisión de producto.
- **Favoritos: la migración desde los ids viejos no borra nada**
  (`canalcasa:favorites` queda de copia). 7 claves las comparten dos canales
  (misma señal en dos categorías): marcar uno marca los dos, aceptado.
- **Numeración opción A** (fijos + alfabético por bloque), no la de huella:
  los números se leen en orden. Orden por texto normalizado y comparación
  simple, **no `Intl.Collator`**: el servidor numera el recorte y la tele la
  lista completa, y deben dar el mismo número.
- **Fuentes `http://…:8000` de iptv-org descartadas**: contenido mixto en la
  web (https), el APK declara `usesCleartextTraffic="false"` y son
  reemisiones no oficiales. Pasarlas por Vercel costaría ancho de banda y
  saldrían desde EE. UU.
- **La revisión de la lista no publica nada**: el gist lo edita el dueño. El
  historial entre semanas va como artefacto, no en `actions/cache` (se borra a
  los 7 días, justo el intervalo).
- **La lista sale de memoria** (`copia-en-memoria.ts`): fresca 5 min y hasta una
  hora mientras se renueva detrás. Si una descarga falla o llega sin canales, se
  sigue con la última buena.
- **No hay datos de audiencia**: «más vistos» es la lista curada más lo de
  este aparato.

## Trampas conocidas

- **`canales-caidos.ts` aparta un canal en ese aparato tras 2 fallos seguidos,
  durante 7 días.** Si se probó fuera del país, puede seguir apartado.
- **El bloqueo por país de chapintv.com es del navegador** (pregunta el país a
  `pro.ip-api.com`); su CDN no bloquea. Si un canal oficial «muere», mirar
  primero si cambió de URL en el `"streamUrl"` del HTML de su página.
- **`posicionesIniciales` manda la cabeza de cada tema** en el recorte; si se
  añade un tema destacado, la prueba «Canales abre con las mismas cabezas»
  es la que avisa.
- **Tizen real da `pointer: coarse`** como un teléfono; ni el emulador ni
  Chrome lo reproducen. Para saber si hay mando: `data-input="dpad"` y
  `esTelevisorUA`.
- **En Tizen 4/5 y varios Android TV las teclas del mando llegan sin nombre**
  (`event.key` = «Unidentified»): usar `teclas-mando.ts`.
- **Samsung no entrega 0-9 ni Info sin `registerKey`** en el cascarón
  (`empaque/tizen/index.html`): cambiarlo exige reempaquetar el `.wgt`. LG
  manda CH+/CH− como 33/34.
- **Certificado de Tizen**: el «default Tizen distributor» instala en el
  emulador y falla en la tele (`install failed[118, -12]`). Hace falta el de
  Samsung (ver `docs/EMPAQUETADO.md`).
- **Los paquetes de tele son cáscaras** que abren la web: un arreglo de la
  app llega solo al recargar, sin `.wgt` ni `.apk` nuevo.
- **Nada de `backdrop-filter` encima del `<video>` en directo**: cambia 25-30
  veces por segundo.
- **Nada de `gap` en flex en lo que vea la tele** (`parrilla-epg.tsx`):
  en webOS y Tizen vale cero. Margen y borde (`soporte-gap.ts`).
- **La pantalla completa nativa del iPhone ignora el `transform`**: ahí Canal
  3 y 7 pueden seguir viéndose apretados.
- **Comprobar `pwd` contra `git worktree list` antes del primer commit**: ya
  pasó trabajar sin querer en el worktree de otro agente.

## Pendientes

- `stream-player.tsx` y `fullscreen-player.tsx` marcan *Large Method*:
  coordinar con `calidad` antes de partirlos.
- El APK de Android TV no traduce `KEYCODE_CHANNEL_UP/DOWN` a teclas de la
  web (hay que hacerlo en `MainActivity.kt`, como Volumen +).
- **Necesita el sí del dueño**: logos de canal más pequeños (lo más pesado de
  la portada, ~1,6 MB en PC; PNG de imgur a 512 px pintados a 88). La vía que
  conserva la transparencia es un redimensionador externo (p. ej. wsrv.nl) con
  vuelta al original: es un servicio de terceros.
- **Opinión del dueño**: un filtro «solo con programación» en la guía de
  pantalla completa; añadir más fijos a `FIJOS_DE_GUATEMALA` (hueco del 1 al
  29).
- **Necesita el sí del dueño**: el filtro de adultos esconde «Stingray Pop Adult
  | Music», que es música («adult pop»). Haría falta una excepción por nombre.
- Si `/api/canales` (~200 KB gzip la primera vez) pesa demasiado: mandar las
  URL de stream aparte y pedir la del canal al sintonizar.
- Backlog sin construir: persistencia del nivel de volumen (hoy
  `recordarSilencio` solo guarda mudo/no mudo), recordatorios de programa y
  buscar «qué están dando» en todos los canales (necesita decisión de
  producto: recorrer la guía de 7.822 canales tiene coste).
