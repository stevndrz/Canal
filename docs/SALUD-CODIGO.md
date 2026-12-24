# Salud del código

Lo que dijo CodeScene, qué se hizo con ello y qué queda. Los pendientes al día
están en `docs/equipo/calidad.md`; el método para refactorizar sin romper
nada, en `.claude/agents/calidad.md`.

## El informe (20 de agosto de 2026)

| Métrica | Valor |
|---|---|
| Líneas de código | 5.789 en 71 archivos |
| Código sano (verde) | 55 % |
| Problemático (amarillo) | 45 % |
| Insano (rojo) | **0 %** |
| Salud media | 9,1 |
| Peor archivo | 7,3 |

No es un proyecto enfermo: el margen está en el amarillo, que son sobre todo
funciones largas y lógica anidada. La nota sale de más de 25 factores no
públicos, así que **no se puede prometer un número**.

**El PDF (*Overview Report*) no trae los hotspots por archivo**; el panel sí.
Esta es la lista del panel:

| Archivo | Salud | Olores |
|---|---|---|
| `epg.ts` | 7,65 → refactorizado, **sin volver a medir** | Bumpy Road · Many Conditionals · Complex Method · Complex Conditional |
| `fullscreen-player.tsx` | 8,29 | Bumpy Road · Complex Method · Large Method |
| `stream-player.tsx` | 8,64 | Bumpy Road · Complex Method · Large Method |
| `m3u.ts` | 8,75 | Many Conditionals · Complex Method |
| `catalog/tmdb.ts` | 8,92 | Many Conditionals · Complex Method |
| `dashboard.tsx` | 9,69 | Complex Method |
| `catalog/catalog.ts` | 9,69 | Complex Method |

## La lección

Antes de tener el panel se estimaron los hotspots con una métrica casera
(tamaño × frecuencia de cambio × anidamiento) y se apostó por
`title-detail.tsx` (466 líneas, 14 niveles). El peor era `epg.ts`, con 157:
`parseXmltv` metía dos bucles con expresiones regulares, cada uno con sus
condicionales, en una sola función. Eso es el *Bumpy Road* —varios baches de
lógica anidada seguidos—, y el modelo **no premia que un archivo sea corto**.
**No estimes: pide la lista del panel.**

## Lo que ya se hizo

| Qué | Resultado |
|---|---|
| Partir `title-detail.tsx` por responsabilidades | 466 → 122 líneas, anidamiento de 14 a 5. Salió de la lista |
| Sacar el conmutador de vistas de `dashboard.tsx` a `vista-activa.tsx` | El `switch` sobre `ViewId` avisa si falta una vista |
| Sacar la elección de motor a `lib/reproduccion/motor.ts` | Lógica probada fuera de React |
| Un solo reloj (`hooks/use-reloj.ts`) | Una implementación en vez de dos |
| `no-unused-vars` en error | Diez símbolos muertos el primer día |
| `epg.ts`: `parseXmltv` partido en `indexarCanales` + `indexarProgramas` + `leerPrograma` | Ataca el Bumpy Road; pasó de 0 pruebas a tenerlas |
| CSS del reproductor tras tres rediseños sin coordinar (PR #28) | Declaraciones duplicadas y clases huérfanas fuera |
| Limpieza general (2026-11-22) | `lib/telemetria.ts`, funciones sin llamador y ~270 líneas de CSS muerto |
| Trabajar con PRs | El informe marcaba 63 commits y 0 PRs; hoy cada cambio entra por PR |

## Los riesgos que siguen

1. **Archivos que lo saben todo.** `dashboard.tsx` (608 líneas) es el que más
   se toca; `native-player.tsx` (1.251) y `stream-player.tsx` (735) crecieron
   con cada función nueva.
2. **Tres verdades para la misma pregunta**: `claseDeEmision`, `claseDeUrl` y
   `detectKind` clasifican URLs de vídeo cada una a su manera. Duplicar no
   rompe nada el día que se escribe; rompe el día que una cambia.
3. **La nota es una foto vieja**: sin la integración de PRs de CodeScene, no
   se sabe si los cambios de noviembre y diciembre la subieron o la bajaron.
