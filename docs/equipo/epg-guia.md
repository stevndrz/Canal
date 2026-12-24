# Memoria de `epg-guia`

Memoria de la guía de programación. La lee el rol `canales`.

```
src/lib/epg.ts · fuentes-guia.ts · copia-en-memoria.ts · leer-con-tope.ts
src/lib/guia-epg.ts · guia-interactiva.ts · guia-por-bloques.ts · parrilla.ts
src/hooks/use-guia-por-bloques.ts
src/components/player/guia-interactiva.tsx · livetv/parrilla-epg.tsx
.github/workflows/guia.yml · scripts/guia/
```

## Estado actual

- **Fuentes, en este orden** (`lib/fuentes-guia.ts`): la diaria propia
  (`GUIA_DIARIA`, la rama `guia` servida desde `raw.githubusercontent.com`),
  la `x-tvg-url` de la lista y `GUIAS_DE_RESPALDO` (hoy open-epg Guatemala),
  que **solo se pide si la nuestra no contesta**: tarda ~1 s y, con la diaria
  al día, no añade ningún canal. `EPG_URL` admite varias separadas por comas y,
  si se pone, manda sola; `no` apaga la guía (lo usa el e2e).
- **Guía diaria**: `guia.yml` corre a las 04:23 de Guatemala los lectores de
  iptv-org/epg y deja `guia.xml.gz` en la rama `guia`.
  `scripts/guia/armar-canales.mjs` cruza la lista con los `*.channels.xml` de
  iptv-org por `tvg-id` y se queda con lo que se ve en casa (en español, o de
  Guatemala, Centroamérica y México). `MANUALES` para los que no se emparejan
  solos: Canal 3 y 7 por mi.tv, TN23 por GatoTV. Hasta 3 rondas: los canales
  sin programas prueban su siguiente sitio. Medido: ~167 canales y ~7.500
  programas; 144 canales de la lista dicen qué dan ahora (antes, 4).
- **`epg.ts`**: `fetchGuias` las pide en paralelo, con tope de 5 s la nuestra
  y 2,5 s las de fuera. `combinarGuias` no mezcla programas de dos fuentes en un
  mismo canal. Cada búsqueda prueba **todas** las candidatas en orden y se queda
  con la primera que tenga algo del momento pedido.
- **Copias en memoria** (`copia-en-memoria.ts`, la usan la lista y las guías):
  se sirve al momento aunque esté algo pasada y se renueva **después** de
  responder; a la red solo se espera en frío. La guía está fresca 10 min y vale
  12 h; tras un fallo no se insiste en 2 min.
- **Emparejar por país** (`idPorPais`): open-epg usa ids como «Canal 7 -
  Televisiete.gt»; se guarda `gt|canal7` y solo se usa si el canal de la lista
  es de ese país. Sin país salían 9 parejas falsas de 12.
- **Guía de pantalla completa** (`player/guia-interactiva.tsx`, cuentas en
  `lib/guia-interactiva.ts`): canales en filas y horas en columnas (2 h en
  pantalla ancha, 1 h en el teléfono). Recorrer no sintoniza: ↑↓ fila, ←→
  horario, RePág/AvPág y CH± una página, Inicio vuelve a ahora, OK sintoniza
  y cierra, Atrás cierra sin salir de pantalla completa. Se cierra sola a los
  30 s. Recorre todas las secciones (`aplanarSecciones`), no solo el contexto
  de zapeo; la cabecera dice «Centroamérica · 74 de 4.816».
- **Parrilla en Canales** (conmutador Lista/Parrilla, la lista por defecto):
  usa el mismo hook que la de pantalla completa. `/api/guia` responde en tuplas
  y acepta `desde` dentro de ±7 días.
- **Se pide por bloques fijos de 40 canales** (`use-guia-por-bloques.ts`): lo que
  ya llegó no se vuelve a pedir y la dirección se repite, así que la guarda el
  borde. Si falla, se reintenta sola al minuto (el cupo del servidor es por
  minuto) o con «Reintentar» en la parrilla. Recorrer la guía eran 60
  peticiones, 31 rechazadas; ahora son 2.
- **Casa dice qué dan ahora** (`queDanAhora` en `lib/guia-epg.ts`).

## Decisiones tomadas

- **La programación de varias horas no viaja con la lista**: `Channel` no
  puede engordar. Se pide por ventana a `/api/guia`.
- **El foco de la guía es estado (fila + instante)**, no `focus()`: al cambiar
  de fila se queda la hora y se elige el programa que la contiene.
- **Solo se pintan las filas de la ventana** y se pide el bloque que las
  contiene, con 6 de margen por arriba y por abajo y 180 ms después de la última
  flecha (`ESPERA_MS`).
- **Lo que llega de fuera tiene tope**: 15 MB comprimida y 150 MB abierta,
  contados mientras baja (`leer-con-tope.ts`), y hasta 3 redirecciones, cada una
  revisada: solo `https`, y a la guía que nombra la lista no se le deja apuntar a
  la red interna.
- **Seguridad de `guia.yml`**: el código de iptv-org corre en un trabajo de
  solo lectura y sin credenciales; otro trabajo, que no ejecuta nada de fuera,
  sube el archivo. La rama `guia` es un solo commit que se reescribe cada día
  (son datos: su historia pesaría 120 MB al año). **No se toca a mano.**
- **Si sale casi vacía** (<1.000 programas, `MINIMO_PROGRAMAS`) no se publica
  y queda la de ayer.
- **Sin guía no se inventa nada**: la fila dice solo el canal.
- Probadas y descartadas como respaldo: epgshare01 México (1 pareja) y Pluto
  TV de i.mjh.nz (ids internos, ninguna).

## Trampas conocidas

- **Vercel despliega toda rama que recibe un push**: la tarea deja en `guia`
  un `vercel.json` con `git.deploymentEnabled: { "guia": false }`. Sin él, un
  error de despliegue al día.
- **En un prerender no se descarga nada ni se mira el reloj** (`io()` en
  `copia-en-memoria.ts`). Next hace uno en cada visita y corta las descargas a
  medias; ese corte se guardaba como «no hay guía» y la portada salía sin ella.
- **GatoTV salía una hora antes**: el lector de iptv-org lee sus horas como de
  Nueva York, pero cada página dice la suya (`utcOffset`).
  `gatotv.com.canalcasa.config.cjs` lo corrige.
- **Los canales de Plex servidos por i.mjh.nz vienen vacíos a menudo**: los
  cubre la segunda ronda.
- **GitHub apaga las tareas programadas de un repo público tras 60 días sin
  actividad**: `revisar-fuentes.mjs` avisa los lunes si la guía tiene más de
  2 días.
- **El ratón quieto robaba el foco** cuando las filas pasaban por debajo: la
  guía usa `onMouseMove`, no `onMouseEnter`.
- **En la parrilla, los tres bordes**: lo que empezó antes de la franja, lo
  que sigue después y los huecos sin guía (hay que dibujarlos o dos programas
  seguidos parecen uno). Las cuentas, en `lib/parrilla.ts` con pruebas.
- **iPhone no ve la guía de pantalla completa**: allí «Pantalla completa»
  abre el reproductor de Apple.

## Pendientes

- Muchas filas siguen diciendo «Sin programación»: ver el filtro propuesto en
  `canales.md`.
- Probar la guía de pantalla completa en una tele de verdad.
- **Del dueño**: quitar del gist la `x-tvg-url`. Apunta a un servidor apagado
  (contesta 503) y desde la guía diaria no hace falta.
