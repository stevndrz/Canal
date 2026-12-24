# CanalCasa

Aplicación web familiar para ver televisión en directo desde una lista M3U,
un catálogo de películas y series (TMDB y servidores externos) y «Ver juntos»
sincronizado entre aparatos con Pusher. No tiene base de datos ni cuentas: el
servidor descarga y normaliza la lista y el catálogo en cada petición, y cada
aparato guarda lo suyo en `localStorage`. Se usa en televisores (Samsung Tizen,
TCL con Android), iPhone y PC.

## Stack

- Next.js 16 (App Router, Turbopack) y React 19, en TypeScript
- Tailwind CSS 4 más dos hojas propias: `src/app/shell.css` y `src/app/globals.css`
- Reproducción: hls.js, mpegts.js y `<video>` nativo
- Pusher (`pusher-js`) para «Ver juntos»
- Pruebas: Vitest (lógica de `src/lib`) y Playwright (`e2e/`)
- Despliegue en Vercel, con `@vercel/analytics` y `@vercel/speed-insights`

## Estructura

```
src/
  app/          Rutas: inicio, peliculas/, series/, anime/, sistema/ y api/
    api/        buscar, canales, guia, pusher/auth, salud, stream
  components/   livetv/, catalog/, player/, media/, shell/, views/ y los reproductores
  hooks/        Estado con ciclo de vida: foco, mando, cast, progreso, sala
  lib/          Lógica pura con sus pruebas (*.test.ts); config.ts y config.server.ts
e2e/            Pruebas de Playwright y su servidor de datos falsos
scripts/        Guía diaria, lista M3U, películas en R2, comprobadores
empaque/        Envoltorios para Tizen y Android TV
docs/           Arquitectura, seguridad, empaquetado y el equipo de agentes
```

El detalle de cada carpeta y las reglas que lo sostienen están en
[`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md).

## Desarrollo

Requiere Node.js de la 22.13 a la 26. El CI y producción usan la 26.

```bash
npm install
npm run dev        # http://localhost:3000
npm run verify     # tipos, lint, pruebas unitarias y build (lo mismo que el CI)
npm run e2e        # Playwright: compila y arranca la app en el puerto 3210
```

Para `npm run e2e`, la primera vez: `npx playwright install chromium`. Se lanza
con el servidor de desarrollo parado, porque compila en `.next`.

Otros scripts: `build`, `start`, `lint`, `typecheck`, `test`, `test:watch` y
`addon` (comprueba un addon de Stremio; ver ARQUITECTURA).

## Variables de entorno

Ninguna es obligatoria: la app compila y arranca recién clonada (el CI compila
sin secretos a propósito). Solo `src/lib/config.ts` (públicas) y
`src/lib/config.server.ts` (servidor, con `import "server-only"`) leen
`process.env`.

| Variable | Dónde | Para qué |
|---|---|---|
| `M3U_URL` | Servidor | Lista de canales. Por defecto, un gist público. No uses una lista de pago en un despliegue público: `/api/canales` reparte sus URLs ([SEGURIDAD](docs/SEGURIDAD.md)) |
| `EPG_URL` | Servidor | Guías XMLTV separadas por comas; sustituye a las de por defecto (rama `guia`, la de la lista y `fuentes-guia.ts`). `no` apaga la guía |
| `TMDB_API_KEY` | Servidor, secreta | Catálogo de películas y series. Sin ella, la sección lo indica y los canales siguen igual |
| `TMDB_API_BASE` | Servidor | Espejo o simulador de TMDB para pruebas. Por defecto, la API pública |
| `STREMIO_MANIFESTS` | Servidor | URLs base de addons de Stremio, separadas por comas: enlaces directos sin iframe |
| `PUSHER_SECRET` | Servidor, secreta | Firma las salas de «Ver juntos» en `/api/pusher/auth` |
| `VIMEUS_API_KEY` | Servidor, secreta | Listados en latino de Vimeus. Sin ella, Vimeus funciona por iframe sin esos extras |
| `CANALES_EN_HTML` | Servidor | `todos` manda la lista entera en el HTML en vez de ~200 canales |
| `NEXT_PUBLIC_PUSHER_KEY` | Pública | Clave de Pusher. Sin ella no aparece «Ver juntos» |
| `NEXT_PUBLIC_PUSHER_CLUSTER` | Pública | Clúster de Pusher. Por defecto `mt1` |
| `NEXT_PUBLIC_PELICULAS_URL` | Pública | URL del bucket de R2 con «Nuestras películas» ([PELICULAS-JUNTOS](docs/PELICULAS-JUNTOS.md)) |
| `NEXT_PUBLIC_VIMEUS_VIEW_KEY` | Pública | *View key* de Vimeus para el iframe. Trae una por defecto |
| `NEXT_PUBLIC_CANAL_INICIAL` | Pública | Canal de arranque, por nombre. Por defecto `Canal 7` |
| `NEXT_PUBLIC_CANALES_CASA` | Pública | Canales fijos de todos los aparatos, separados por comas |
| `NEXT_PUBLIC_EMBED_PROVIDER_MOVIE` / `_TV` | Pública | Servidor de embeds propio; admite `{tmdbId}`, `{season}` y `{episode}` |

Las `NEXT_PUBLIC_*` se graban al compilar: cambiarlas exige redesplegar.

## Despliegue

Vercel, conectado a este repositorio de GitHub:

1. Proyecto `canal`, framework Next.js. No hay `vercel.json` ni base de datos
   que preparar. La versión de Node la decide `engines` en `package.json`, no el
   ajuste del proyecto: Vercel coge la más nueva que quepa en el rango (la 26).
2. Producción sale de `main`. Las demás ramas generan vistas previas, que
   piden sesión de Vercel (los dominios propios no).
3. Las variables van en *Settings → Environment Variables*. Las secretas
   (`TMDB_API_KEY`, `PUSHER_SECRET`, `VIMEUS_API_KEY`) se marcan *Sensitive* y
   nunca llevan `NEXT_PUBLIC_`.

Flujos de GitHub Actions (`.github/workflows/`):

- `ci.yml`: `npm audit`, tipos, lint, pruebas y build; y en otro trabajo, `npm run e2e`.
- `guia.yml`: cada madrugada reescribe la rama `guia` con la guía de canales. No se toca a mano.
- `revisar-fuentes.yml`: cada lunes comprueba canales y servidores y abre un issue si algo cae.
- `apk.yml`: a mano, genera el APK para Android TV.

## Documentación

- [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md): dónde vive cada cosa, reglas, pruebas, reproducción y mando
- [`docs/SEGURIDAD.md`](docs/SEGURIDAD.md): credenciales, CSP y riesgos aceptados
- [`docs/EMPAQUETADO.md`](docs/EMPAQUETADO.md): instalar en Tizen y Android TV
- [`docs/PELICULAS-JUNTOS.md`](docs/PELICULAS-JUNTOS.md): películas propias en R2 y «Ver juntos»
- [`docs/FUENTE-PROPIA.md`](docs/FUENTE-PROPIA.md): «Mi enlace»
- [`docs/VIMEUS-JUNTOS.md`](docs/VIMEUS-JUNTOS.md): Vimeus en «Ver juntos»
- [`docs/SALUD-CODIGO.md`](docs/SALUD-CODIGO.md): estado del código y plan de refactor
- [`docs/EQUIPO.md`](docs/EQUIPO.md) y [`AGENTS.md`](AGENTS.md): el equipo de agentes y sus reglas

## Licencia

[MIT](LICENSE).
