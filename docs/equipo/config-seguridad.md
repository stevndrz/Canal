# Memoria de `config-seguridad`

Las reglas están en `.claude/agents/config-seguridad.md`. El documento de
referencia es `docs/SEGURIDAD.md` (qué se protege, qué no y por qué); aquí va
lo que hay que saber para seguir.

Zona: credenciales, cabeceras de seguridad y CSP (`next.config.ts`),
`config.ts` / `config.server.ts`, `url-segura.ts`, `limite-peticiones.ts`.

## Estado actual

- **Árbol versionado limpio de secretos** (auditado 2026-12-24: claves AWS,
  privadas, `ghp_`/`sk-`/`xox*`, JWT). `TMDB_API_KEY` solo se lee de
  `process.env` (`config.server.ts`), sin valor de reserva.
- **El token viejo de TMDB sigue en el historial de Git** y ya se rotó
  (2026-08-31, cargado en Vercel como `TMDB_API_KEY`).
- **CSP** en `next.config.ts`: cabeceras generales y `CABECERAS_API` cerrada
  del todo en `/api/*`, con las omisiones documentadas.
- **Freno de peticiones** (`limite-peticiones.ts`): 30 por minuto por IP y un
  tope global, **por cupo** (`"general"`, `"sala"`). `/api/pusher/auth` tiene
  su propio cupo: en casa todos salen por la misma IP y el buscador dejaba sin
  sala (pasó en el #94). Los cupos son nombres fijos del código. Lo que el cupo
  por IP ya rechaza no gasta el global: un aparato en bucle dejaba en 429 a toda
  la casa.
- **Versión de Node**: la decide `engines` en `package.json`, no el ajuste del
  proyecto en Vercel. Con `>=20.9` producción ya iba con la 26 y habría saltado
  sola a la 28. El CI usa la misma; si se cambia una, se cambia la otra.
- **Dependabot**: `dependabot.yml` abre PRs de versión, pero las **alertas de
  seguridad están apagadas** en el repositorio (comprobado el 2026-11-28:
  `gh api repos/stevndrz/Canal/dependabot/alerts` → 403 «disabled»).
  `npm audit` en cero.

## Decisiones tomadas

- **No reescribir el historial de Git para «borrar» un secreto filtrado.**
  Clones y forks ya lo tienen; lo único que lo neutraliza es rotarlo.
- **La CSP no lleva `script-src`, `media-src` ni lista de `frame-src`**: un
  nonce rompe `cacheComponents` (PPR), `media-src` fijo rompería canales
  cuando un proveedor rota de dominio, y los proveedores de cine redirigen a
  dominios que no salen en el código. Riesgos 3 y 6 de `SEGURIDAD.md`.
- **La view key de Vimeus (`vimeusViewKey`, en `config.ts`) es pública a
  propósito**: la publica todo sitio que usa su generador de embeds. La secreta
  es `VIMEUS_API_KEY`, solo de servidor. `config.ts` y `providers.ts` cruzan al
  navegador: no se añade ahí nada que no sea público.
- **El freno de la sala no afloja nada**: sigue en 30/min por IP; solo deja de
  pagarlo el catálogo. El tope serio es el Firewall de Vercel.

## Trampas conocidas

- **Los JWT de `src/lib/logo-index.json` son URLs firmadas de un CDN de
  logos**, no credenciales: falso positivo al escanear.
- **Las variables `NEXT_PUBLIC_*` se escriben literalmente**, nunca con
  índice calculado: Next las sustituye buscando el texto exacto.
- **`serverConfig` es una función**, no un objeto: evaluado al importar
  congelaría el vacío del navegador.
- **No pegar nunca un secreto** en un documento, un PR ni un chat, ni siquiera
  el viejo de TMDB.

## Pendientes

- **Del dueño, en GitHub** (Settings → Code security): activar *Secret
  scanning*, *Push protection* y las alertas de Dependabot.
- **Del dueño, en Vercel**: una regla de límite por IP en `/api/*` (Firewall →
  Rate limiting).
- **Del dueño**: si alguna vez puso la llave de R2 con el comando antiguo
  (`rclone config create … secret_access_key …`), rotarla (ver
  `docs/PELICULAS-JUNTOS.md`).
- Sin explorar: escaneo de secretos en el CI (gitleaks o trufflehog) y la CSP
  en modo `report-only` con un endpoint de reporte.
- Nadie ha comprobado en vivo que el token viejo de TMDB ya no responde. No es
  urgente.
