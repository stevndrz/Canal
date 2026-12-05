/** Sin iPad: ahí la Fullscreen API sí funciona (y se anuncia como «Macintosh»). */
export function esIPhone(): boolean {
  return /iPhone|iPod/.test(navigator.userAgent);
}

/** No distingue mando de dedo (eso lo hace `useRemoteInput`): solo decide si poner foco inicial. */
export function esPunteroTosco(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(pointer: coarse)").matches ?? false;
}

/**
 * Por User-Agent para decidirlo en el servidor: el orden de servidores va en el primer render.
 * Un falso positivo no rompe nada: como mucho reordena.
 */
export function esTelevisorUA(userAgent: string): boolean {
  return PATRON_TELEVISOR.test(userAgent);
}

/** Suelta para que el guion de arranque de `layout.tsx` la copie como cadena. */
export const PATRON_TELEVISOR =
  /Tizen|Web0S|WebOS|SmartTV|Smart-TV|HbbTV|NetCast|VIDAA|BRAVIA|AppleTV|GoogleTV|Android TV|CrKey|Roku|PhilipsTV|AFT[A-Z]/i;
