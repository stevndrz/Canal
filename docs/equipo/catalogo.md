# Memoria de `catalogo`

Las reglas están en `.claude/agents/catalogo.md`. Aquí, lo que hay que saber
para seguir. Las guías largas de esta zona: `docs/PELICULAS-JUNTOS.md` (el PC,
R2 y la sala), `docs/VIMEUS-JUNTOS.md` (qué se puede con Vimeus) y
`docs/FUENTE-PROPIA.md` (Mi enlace).

```
src/app/peliculas/ · src/app/api/buscar/ · src/app/api/pusher/
src/components/catalog/ · views/fuente-view.tsx · sala-cine.tsx · entrar-sala.tsx · native-player.tsx
src/lib/catalog/ · lib/fuente-propia/ · lib/ver-juntos/
src/hooks/use-ver-juntos.ts · use-buscar-titulos.ts · use-fuentes.ts · use-estado-pc.ts
scripts/peliculas/sincronizar/
```

**No toco:** nada de `livetv/`, `m3u.ts`, `epg.ts`, ni el CSS.

## Estado actual

### Catálogo (TMDB)

- **Secciones** `/peliculas`, `/series` y `/anime`: el mismo componente
  (`seccion-catalogo.tsx`); el modelo en `lib/catalog/secciones.ts`, las filas
  en `FILAS_PELICULAS` / `FILAS_SERIES` / `FILAS_ANIME` (`discover.ts`). Las
  fichas siguen en `/peliculas/[mediaType]/[id]`. `/peliculas?tipo=tv`
  redirige a `/series`. La barra marca la sección también dentro de una ficha
  (`seccionDeRuta`).
- **Anime = Animación (16) + idioma original japonés.** El género elegido se
  suma a Animación (`with_genres=16,35`).
- **Ficha**: tráiler e IMDb (`append_to_response=videos`), «También te puede
  interesar» (`fetchRecommendations` + `fetchSimilar`), `error.tsx` propio.
- **Seguir viendo y Mi lista** viven en el aparato y guardan la tarjeta de cada
  título (`continuar.ts`, `mi-lista.ts`), sin pedir nada a TMDB. Con la clave
  sola, un título se veía nada más los días que venía en alguna fila. El «＋» de
  la portada solo guarda la clave: la tarjeta la apunta `useRecordarTarjetas`.
- **Modo cine en la tele**: `TitleDetail` guarda `modoCine` (arranca con
  `enTelevisor`); `FichaReproductor` no se desmonta al entrar o salir, solo
  cambia la clase del contenedor. Atrás cierra el modo cine y la segunda vez
  vuelve como siempre.
- **Servidores**, en este orden (`providers.ts`): Vimeus (latino, también
  series y anime, `vimeus.net` con la view key de la casa), Vidzee, Multiembed
  (en la tele, al final), Vidrock. Retirados: vidsrc.pm, Videasy, VidLink.
  Solo Vimeus filtra por estado (404 exacto por episodio); los demás dan 200
  aunque no tengan el título. Uno que se saltó solo se puede volver a elegir a
  mano, y con todos saltados sale «Volver a intentarlo»: en una tele no hay
  forma de recargar. Los «Directo» (Stremio) se piden a la vez, no después.
- **Lo que viene en la URL** (filtros, página) pasa por `filtro-de-url.ts`: un
  parámetro repetido o `?pagina=2.5` dejaban la pantalla vacía.
- **Vimeus API** (`VIMEUS_API_KEY`, `lib/catalog/vimeus.ts`): riel «Recién
  llegadas en latino» y marca «Latino» en episodios. Su respuesta real no es
  la de su documentación: se leen `data.result` y `data.pages`.
- **Rescate en la tele** (`lib/reproduccion/rescate-en-tele.ts`): con puerta
  antirrobot, a los 8 s se devuelve el mando y se descarta el servidor; en la
  app de Android (`enLaAppDeAndroid`) no se rescata (Atrás lo atiende
  `MainActivity`); en Samsung, a los 20 s se devuelve el mando **sin**
  descartar.
- **App Android**: `onCreateWindow` descarta los pop-ups y
  `shouldOverrideUrlLoading` no deja salir del dominio. Efecto aceptado: en la
  tele, los enlaces externos (IMDb, tráiler) no hacen nada.

### Nuestras películas y la sala (Mi enlace)

- **El PC** (`scripts/peliculas/sincronizar/`, Node con pruebas): la carpeta
  es la biblioteca; `plan.mjs` reconoce la misma película renombrada por
  huella (tamaño + 4 MB del principio y del final). Panel local
  (`panel.mjs` + `panel/index.html`) con agregar, borrar, subtítulos y
  «Descargar desde un enlace» (`lib/descargar.mjs`). Tarea de Windows cada
  10 min (`tarea.mjs`, `--automatico`). Escribe `peliculas/estado.json` en el
  bucket (`lib/estado-publico.mjs`); la app lo enseña (`use-estado-pc.ts`:
  cada 15 s si el PC trabaja, 60 s si no, nunca con la pestaña oculta).
- **Pantalla por estados** (`fuente-view.tsx`): cargando · vacío · eligiendo ·
  esperando · viendo · pausa, con un solo botón principal cada uno. Con sala
  recordada, el principal es «Volver a la sala 8047».
- **Sala**: código de 4 cifras, canal Pusher `presence-juntos-\d{4}` firmado
  por `/api/pusher/auth` con el id y el alias del aparato. Presencia con
  estado (mensaje `aqui`: Viendo / En la sala / Fuera un momento). La sala
  vive en `localStorage` 6 h (`VIGENCIA_SALA_MS`) y, si se estuvo en ella hace
  menos de 30 min, la app abre en Mi enlace.
- **Invitar**: `navigator.share` con `/?sala=8047` (o copiar el enlace). En la
  tele y el PC, un QR (`QrSala`, `qrcode-generator` cargado en diferido; se
  calcula en el aparato). Quien entra por enlace sin nombre ve una bienvenida
  de tres pasos.
- **Seguir otro día**: historial por aparato (`canalcasa:juntos-historial`,
  30 entradas), «Retomar en 47:10» (`irA` + `empezar`, sin mensaje nuevo) y
  «Volver a la sala» (`canalcasa:juntos-ultima-sala`).
- **Sincronía suave con Vimeus** (`sala-suave.tsx`, `lib/ver-juntos/reloj.ts`):
  un reloj compartido por el evento `client-reloj`; no toca el reproductor del
  proveedor. Detalle en `docs/VIMEUS-JUNTOS.md`.
- **Quién dice por dónde va la sala** (`contestaAlHola` en `sala.ts`): a quien
  llega le contesta quien dirige; si es él quien vuelve, los que la tienen
  empezada, y calla 3 s (`OIR_PRIMERO_MS`) antes de mandar su pulso. Dentro de
  una sala nadie salta a su posición guardada (`retoma={!enSala}`).
- La conexión de sala es una sola: `lib/ver-juntos/conexion.ts`, usada por
  `use-ver-juntos.ts` y por la sincronía suave.

## Decisiones tomadas

- **La credencial de TMDB no sale al navegador**: la búsqueda pasa por
  `/api/buscar`.
- **El catálogo no se almacena**: cada página se pide al navegar (la caché es la
  de `cacheLife`, en el servidor). Lo del aparato son solo las tarjetas de lo
  que alguien empezó o guardó.
- **TMDB no sirve páginas por encima de 500** aunque diga que hay miles
  (`TOPE_PAGINAS_TMDB`).
- **El cambio de servidor lo hace la persona**: el iframe es de otro dominio;
  no se sabe si cargó ni en qué idioma está.
- **`src/data/catalog.json` vacío**, todo de TMDB. El mecanismo manual sigue
  por si acaso.
- **Solo se promete lo que se sabe**: «hablada en español» solo si TMDB dice
  que se rodó así; para el resto, subtítulos.
- **Los iframes van sin `sandbox`**: se probó por proveedor y en casa del
  dueño ninguno reproducía; varios lo detectan. Los anuncios se aceptan a
  cambio de que funcione. No se esquiva la detección de sandbox de nadie.
- **En la tele no se descarta un servidor que puede estar sonando**: desde
  fuera no se sabe si el vídeo va bien.
- **Sala: no hay anfitrión fijo.** Dirige quien eligió la película (su pulso
  de 5 s corrige); si no está, quien llegó antes. Play, pausa y saltos de
  cualquiera pasan en todos. **La última película elegida manda** (versión
  entera, no hora: las teles van con el reloj desviado; desempate por id).
- **El código de sala no es secreto** (10.000 salas): quien entrara podría
  pausar o cambiar la película, y se le vería en la presencia.
- **Mensajes nuevos de la sala**: que las versiones viejas los ignoren
  (`leerMensaje` devuelve `null` con lo que no conoce).
- **El PC nunca borra solo**: en automático, huérfanas, reemplazos,
  subtítulos borrados y «no cabe en 10 GB» quedan en `pendientes`, y no se
  llama a `purge`/`deletefile` (hay una prueba). El dueño no quiso aviso al
  teléfono.
- **Borrar desde el panel**: primero el PC (a la Papelera), luego la nube. Al
  revés, si la nube fallara, la siguiente vuelta la volvería a subir. Su
  carpeta entera, solo si no guarda otro vídeo (`rutasDeLaPelicula`).
- **Un subtítulo es del vídeo con el nombre más largo que coincida**
  (`videoDelSubtitulo`): «Toy Story 2.es.srt» también empieza como «Toy Story».
- **Cada película sube a una carpeta nueva** `<id>-<huella6>` y se comprueba
  con `rclone check` antes de apuntarla en el catálogo; se guarda
  `catalogo.anterior.json` y nunca se escribe si no se pudo leer.
- **Descargar desde un enlace**: solo enlaces directos http(s); una respuesta
  `text/html` se rechaza. No se resuelven páginas de descarga ni nada de
  Vimeus. No se bloquean direcciones de la red local (un disco de red es uso
  legítimo; el panel solo lo usa el dueño).
- **Panel**: solo `127.0.0.1`, token por sesión, rechaza otro Host/Origin; las
  rutas salen del escaneo del servidor, nunca del navegador.
- **`estado.json` nunca rompe la sincronización** y no lleva rutas ni el
  texto de los errores (hay una prueba). Sin él (404) la app no enseña nada.
- **Vimeus**: no se forja el token `cf` de `/cf/*` ni se extrae su vídeo.

## Trampas conocidas

- **Pulsos viejos que deshacen una pausa**: un pulso se aplica 150 ms después
  de llegar y se descarta si este aparato mandó algo hace menos de 1,5 s
  (`pulsoVigente`, `eco.ts`). Para reproducirlo, `entregarTarde` en
  `pusher-falso.ts`.
- **Lo esperado se borra en cuanto un evento no es eco** (`esperadoRef`): si
  no, un play que coincida con la última orden no se manda.
- **El desbloqueo de sonido de Safari** (play y pausa al pulsar «Empezar») no
  debe salir a la sala: `desbloqueandoRef`.
- **`sessionStorage` lo vacía el iPhone al cerrar la app**: lo que deba
  sobrevivir, en `localStorage` con hora.
- **Cuatro cifras en la casilla del alias** se rechazan: la gente escribía el
  código ahí.
- **Una copia sin la fecha del original** parece recién descargada y la
  biblioteca la salta 2 min: `agregar.mjs` y `descargar.mjs` fijan la fecha.
- **El `.vbs` de la tarea se escribe en UTF-16 con BOM** (rutas con acentos).
- **Con rclone cifrado, la tarea no puede pedir la contraseña**: falla
  diciéndolo; salida: `RCLONE_PASSWORD_COMMAND` (sin receta probada).
- **El Explorador hereda el PATH de cuando arrancó**: los `.cmd` buscan Node
  con `buscar-node.cmd` y `refrescarPath()` lee el del registro.
- **`vimeus.com` murió con un 200** (redirige a una página de aparcamiento):
  comprobar por estado no basta. Hoy es `vimeus.net`.
- **Atrás en la app de Android** llega lanzado en `window`, y ahí la captura no
  sirve: saltan todos los oyentes por orden de registro. Por eso cerraba el
  panel y además salía de la pantalla. `lib/teclas-de-android.ts` lo relanza
  desde el elemento con foco. La app 1.0.1 pregunta primero a la página; la
  1.0.0 hace antes `webView.goBack()` y desde una ficha se va entera.
- **Anidar `.ficha-cuerpo` alrededor de un `MediaRail` dobla el
  `padding-left`**: el riel va directo en `.app-shell`.
- **Calentar TMDB al arrancar el servidor no funciona**: `cacheLife()` solo vale
  dentro de una petición (se probó con `instrumentation.ts`).
- **En el contenedor, el `fetch` de Node no usa el proxy**:
  `NODE_USE_ENV_PROXY=1 npm run dev`.
- **El Chromium de pruebas no trae H.264** y JWPlayer da el error 102630: «no
  reproduce aquí» no es «no reproduce».

## Pendientes

- **Encargo abierto: una API de películas con audio latino.** De cada
  candidata: ¿clave?, ¿límite?, ¿caduca el enlace?, ¿el latino se pide o se
  supone?, ¿qué pasa el día que se caiga? Descartado, no reproponer sin
  argumento nuevo: scraping en caliente (Cinecalidad: enlaces que caducan en
  horas y un Chromium que no cabe sin servidor) y BitTorrent en el navegador
  (solo WebRTC; funciona el web seed `ws=`, ya en `lib/fuente-propia/magnet.ts`).
- **Del dueño**: mandar a Vimeus el mensaje de `docs/VIMEUS-JUNTOS.md`;
  decidir si se pone `STREMIO_MANIFESTS` (daría controles propios en el
  catálogo).
- Sin probar en aparatos reales: Windows (selectores, Papelera, `schtasks`,
  rutas con `\`), la hoja de compartir del iPhone, abrir el enlace desde
  WhatsApp, escanear el QR desde el sofá, Pusher real y la TCL con el rescate
  nuevo.
- **«Quitar de Seguir viendo»**: `olvidarTitulo` (`use-progreso.ts`) y `olvidar`
  (`use-continuar.ts`) están hechas y probadas, pero no hay botón que las use.
- Backlog: insignias «disponible en» (TMDB `watch/providers`), página de
  reparto, auto-avance al siguiente episodio (solo con `<video>` propio).
- El tráiler del héroe de `/peliculas` cuesta una petición extra a TMDB
  (cacheada un día); si importa, dejarlo solo en la ficha.
