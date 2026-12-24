# Memoria de `dispositivos`

Las reglas están en `.claude/agents/dispositivos.md`. No tengo archivos:
recorro la app y reporto. **No arreglo nada.**

## Estado actual

| Aparato | Viewport |
|---|---|
| iPhone | 393 × 852, táctil |
| PC | 1600 × 1000, ratón |
| Televisor | 1920 × 1080, mando (UA de Tizen) |
| Ventana estrecha | 720 × 900 |

- Las pruebas de navegador guardadas están en `e2e/` (`npm run e2e`); el
  proyecto `safari` (WebKit) corre en el CI.
- La tele de la familia con la app de Android es una TCL; el APK sale del
  workflow `apk.yml` (artefacto `canalcasa-androidtv`).

## Decisiones tomadas

- **Interceptar las imágenes de TMDB o no juzgo nada.** El navegador sin
  pantalla de este entorno no sale a `image.tmdb.org`: sin servir un arte
  desde disco se ven rectángulos negros y se reportan fallos que no existen.
- **Decir también qué revisé y estaba bien.** Un informe que solo lista fallos
  no distingue «lo miré» de «no lo miré».

## Trampas conocidas

- **Buscar el servidor por PID.** `pkill -f "next start"` coincide con el
  propio comando que lo ejecuta y mata el shell.
- **El emulador no es la tele**: Tizen real da `pointer: coarse`, y las
  puertas antirrobot de los proveedores solo salen con el mando físico.
- **ADB por wifi no llega** en casa: la PC (`192.168.1.x`) y la tele
  (`192.168.5.x`, un nodo mesh Nexxt en modo Router) están en subredes
  distintas. Para depurar por wifi habría que pasar el mesh a modo Puente.
- **Instalar el APK a mano**: memoria USB en **FAT32** (NTFS no la leía bien)
  con el `.apk` en la raíz, desde el gestor de archivos de la tele con
  «orígenes desconocidos» permitido.

## Ya corregidos: no reportarlos como nuevos

- Reproductor por debajo de la cabecera en móvil (41 px).
- Ocho destinos apelmazados en la barra inferior → cinco y «Más».
- Pantalla completa en iPhone que dejaba la barra de Safari.
- La rejilla de Canales con tres hijos y dos columnas declaradas.
- Filas de canal de 154 px por no ser flex el botón interior.
- Chips «Infantil297» sin `gap`.
- Caja blanca al tocar: destello nativo + foco automático del mando.
- La imagen del héroe cortándose en seco en vez de disolverse.
- En la tele, el reproductor «como una página»: vídeo diminuto y barra de
  botones enorme (rediseñado en `player/controles-vivo.tsx`).

## Pendientes

- Repaso en aparatos reales de lo que las memorias de cada rol dejan «sin
  probar en el iPhone / la tele», sobre todo Mi enlace y la sala.
- De la revisión general (2026-12-24), probado solo en simulación: Atrás en la
  TCL (cierra solo lo de encima), la barra de una película que se esconde sola
  (tele e iPhone), cortar internet y volver, la sala cuando se cae quien dirige,
  y en Windows borrar una película que comparte carpeta con otra.
