"use client";

import { useCallback, useEffect } from "react";
import { esPunteroTosco, esTelevisorUA } from "@/lib/dispositivo";
import { relanzarDesdeElFoco } from "@/lib/teclas-de-android";

// Al cargar el módulo y no en un efecto: tiene que registrarse antes que cualquier otro oyente.
if (typeof window !== "undefined") window.addEventListener("keydown", relanzarDesdeElFoco);

/** Códigos de tecla de los mandos reales, además de las flechas del teclado. */
const BACK_KEYCODES = new Set([
  10009, // Samsung Tizen
  461, // LG webOS
  27, // Escape
]);

/** Exportada porque `fullscreen-player.tsx` tiene su propio `keydown`: así no divergen. */
export function esTeclaAtras(event: Pick<KeyboardEvent, "key" | "keyCode">): boolean {
  return (
    BACK_KEYCODES.has(event.keyCode) ||
    event.key === "Escape" ||
    event.key === "GoBack" ||
    event.key === "BrowserBack"
  );
}

type Dir = "up" | "down" | "left" | "right";

interface Candidate {
  el: HTMLElement;
  rect: DOMRect;
  /** Vive en una barra fija (navegación), no en el contenido que scrollea. */
  chrome: boolean;
}

/** `.focus()` en un div corriente no hace nada y atasca la navegación sin error. */
const ENFOCABLES = new Set(["A", "BUTTON", "INPUT", "SELECT", "TEXTAREA", "VIDEO"]);

function esEnfocable(el: HTMLElement): boolean {
  if (el.tabIndex >= 0) return true;
  return ENFOCABLES.has(el.tagName) && !el.hasAttribute("disabled");
}

/** Un `[data-nav-ambito]` encierra al mando: lo de debajo sigue en la página pero está tapado. */
function collect(root: HTMLElement): Candidate[] {
  const ambito = root.querySelector<HTMLElement>("[data-nav-ambito]");
  return [...(ambito ?? root).querySelectorAll<HTMLElement>("[data-nav]")]
    .filter((el) => !el.hasAttribute("disabled") && el.offsetParent !== null && esEnfocable(el))
    .map((el) => ({
      el,
      rect: el.getBoundingClientRect(),
      chrome: el.closest("[data-nav-chrome]") !== null,
    }))
    .filter(({ rect }) => rect.width > 0 && rect.height > 0);
}

/** Las barras fijas siempre están pegadas al borde: sin coste, ganaban cualquier ↑. */
const COSTE_CHROME = 4000;

/** Elige el vecino real en la dirección pulsada, no el siguiente del DOM. */
function pick(
  from: DOMRect,
  candidates: Candidate[],
  dir: Dir,
  desdeChrome: boolean,
): HTMLElement | null {
  const cx = from.left + from.width / 2;
  const cy = from.top + from.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  candidates.forEach(({ el, rect, chrome }) => {
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const dx = x - cx;
    const dy = y - cy;

    // Debe estar realmente en esa dirección, con un umbral que evita
    // que un vecino casi alineado gane por 1px.
    const primary =
      dir === "up" ? -dy : dir === "down" ? dy : dir === "left" ? -dx : dx;
    if (primary < 12) return;

    const vertical = dir === "up" || dir === "down";

    // Izquierda y derecha no cambian de fila: si no, → en el último botón del héroe iba a la barra.
    // Arriba y abajo sí, y ahí la desviación solo se penaliza.
    if (!vertical) {
      const solape = Math.min(from.bottom, rect.bottom) - Math.max(from.top, rect.top);
      if (solape <= 0) return;
    }

    const secondary = vertical ? Math.abs(dx) : Math.abs(dy);

    // Se prefiere la misma columna/fila, e ir a una barra cuesta salvo que ya se venga de una.
    const score = primary + secondary * 2.2 + (chrome && !desdeChrome ? COSTE_CHROME : 0);
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  });

  return best;
}

/**
 * ¿La flecha sale del campo o mueve el cursor? ↑↓ siempre salen de una línea; ←→ solo
 * desde el borde. Antes los campos atrapaban al mando.
 */
export function saleDelCampo(
  campo: Pick<HTMLInputElement, "tagName" | "value" | "selectionStart" | "selectionEnd">,
  tecla: string,
): boolean {
  const unaLinea = campo.tagName === "INPUT";
  if (tecla === "ArrowUp" || tecla === "ArrowDown") return unaLinea;
  if (tecla !== "ArrowLeft" && tecla !== "ArrowRight") return false;
  if (campo.value.length === 0) return true;
  const { selectionStart: inicio, selectionEnd: fin } = campo;
  // Campos sin cursor que consultar (email, number): las flechas son suyas.
  if (inicio === null || fin === null || inicio !== fin) return false;
  return tecla === "ArrowLeft" ? inicio === 0 : fin === campo.value.length;
}

/** Por nombre o por código: hay mandos que mandan los números como "Unidentified". */
export function digitoDeTecla(evento: Pick<KeyboardEvent, "key" | "keyCode">): string | null {
  if (/^[0-9]$/.test(evento.key)) return evento.key;
  if (evento.key && evento.key !== "Unidentified") return null;
  if (evento.keyCode >= 48 && evento.keyCode <= 57) return String(evento.keyCode - 48);
  if (evento.keyCode >= 96 && evento.keyCode <= 105) return String(evento.keyCode - 96);
  return null;
}

/** La entrada de una vista (`data-nav-entrada`), en vez de la marca de la barra. */
function destinoDeEntrada(root: HTMLElement, candidatos: Candidate[]): Candidate | null {
  const anclas = root.querySelectorAll<HTMLElement>("[data-nav-entrada]");
  for (const ancla of anclas) {
    const dentro = candidatos.find(({ el }) => el === ancla || ancla.contains(el));
    if (dentro) return dentro;
  }
  return null;
}

/** Entrar a un `data-nav-grupo` lleva a su marcado (`aria-pressed`), no al más cercano. */
function entradaDeGrupo(siguiente: HTMLElement, actual: HTMLElement): HTMLElement {
  const grupo = siguiente.closest<HTMLElement>("[data-nav-grupo]");
  if (!grupo || grupo.contains(actual)) return siguiente;
  return grupo.querySelector<HTMLElement>('[data-nav][aria-pressed="true"]') ?? siguiente;
}

/** Si encima hay un título de sección, también tiene que verse bajo la barra. */
export function cajaConTitulo(el: HTMLElement): { top: number; bottom: number } {
  const caja = el.getBoundingClientRect();
  const previa = el.closest(".livetv-item")?.previousElementSibling;
  if (previa?.classList.contains("livetv-seccion")) {
    return { top: previa.getBoundingClientRect().top, bottom: caja.bottom };
  }
  return { top: caja.top, bottom: caja.bottom };
}

/** El scroll nativo de `focus()` lo pegaba al borde, debajo de la barra fija. */
function aLaVistaEnLaVentana(el: HTMLElement) {
  const caja = cajaConTitulo(el);
  let barra = 0;
  for (const cromo of document.querySelectorAll<HTMLElement>("[data-nav-chrome]")) {
    const r = cromo.getBoundingClientRect();
    if (r.height > 0 && r.top <= 0) barra = Math.max(barra, r.bottom);
  }
  if (caja.top < barra + 8 || caja.bottom > window.innerHeight - 8) {
    window.scrollBy({ top: caja.top - barra - 24 });
  }
}

/** Lo mínimo para que la caja quede entre la barra y el borde; al bajar avanza una fila. */
export function desplazamientoBajoLaBarra(
  caja: { top: number; bottom: number },
  barra: number,
  altoVentana: number,
): number {
  if (caja.top < barra + 8) return caja.top - barra - 24;
  if (caja.bottom > altoVentana - 8) return caja.bottom - altoVentana + 24;
  return 0;
}

function dentroDeAlgoFijo(el: HTMLElement): boolean {
  for (let nodo: HTMLElement | null = el; nodo; nodo = nodo.parentElement) {
    if (nodo.hasAttribute("data-nav-chrome") || getComputedStyle(nodo).position === "fixed") return true;
  }
  return false;
}

/** `focus()` da por visible lo que está bajo la barra fija; dentro de algo fijo no se mueve la página. */
function corregirBajoLaBarra(el: HTMLElement) {
  if (dentroDeAlgoFijo(el)) return;
  let barra = 0;
  for (const cromo of document.querySelectorAll<HTMLElement>("[data-nav-chrome]")) {
    const r = cromo.getBoundingClientRect();
    if (r.height > 0 && r.top <= 0) barra = Math.max(barra, r.bottom);
  }
  const delta = desplazamientoBajoLaBarra(cajaConTitulo(el), barra, window.innerHeight);
  if (delta !== 0) window.scrollBy({ top: delta });
}

/** Deja el elemento a la vista sin usar scrollIntoView (mueve la ventana en Tizen). */
export function scrollNearest(el: HTMLElement) {
  let parent = el.parentElement;
  while (parent) {
    const style = getComputedStyle(parent);
    const scrollsY = /(auto|scroll)/.test(style.overflowY) && parent.scrollHeight > parent.clientHeight;
    const scrollsX = /(auto|scroll)/.test(style.overflowX) && parent.scrollWidth > parent.clientWidth;

    if (scrollsY || scrollsX) {
      const er = el.getBoundingClientRect();
      const pr = parent.getBoundingClientRect();
      const pad = 28;
      if (scrollsY) {
        if (er.top < pr.top + pad) parent.scrollTop += er.top - pr.top - pad;
        else if (er.bottom > pr.bottom - pad) parent.scrollTop += er.bottom - pr.bottom + pad;
      }
      if (scrollsX) {
        if (er.left < pr.left + pad) parent.scrollLeft += er.left - pr.left - pad;
        else if (er.right > pr.right - pad) parent.scrollLeft += er.right - pr.right + pad;
      }
    }
    parent = parent.parentElement;
  }
}

export interface SpatialNavOptions {
  /** Contenedor donde buscar elementos [data-nav]. */
  rootRef: React.RefObject<HTMLElement | null>;
  /** Tecla Atrás del mando (Escape / 10009 Tizen / 461 webOS). */
  onBack?: () => void;
  /** Dígito 0-9 del mando para canal directo. */
  onDigit?: (digit: string) => void;
  /** Apaga el movimiento del foco, no Atrás: es la única salida del reproductor con mando. */
  enabled?: boolean;
}

export function useSpatialNav({ rootRef, onBack, onDigit, enabled = true }: SpatialNavOptions) {
  /** Sin nada enfocado las flechas no tienen de dónde partir y el mando parece muerto. */
  const focusFirst = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;

    /**
     * Con dedo no (sería un recuadro al abrir). `pointer: coarse` no distingue mando de dedo,
     * así que manda `data-input="dpad"` o, si aún no llegó una flecha, el UA de tele.
     */
    const esMando =
      document.documentElement.dataset.input === "dpad" ||
      (typeof navigator !== "undefined" && esTelevisorUA(navigator.userAgent));
    if (esPunteroTosco() && !esMando) return;
    /** Con ratón tampoco al cargar: Chrome pinta el anillo en un `.focus()` de guion. */
    if (!esMando && (!document.activeElement || document.activeElement === document.body)) return;
    const candidates = collect(root);
    const entrada = destinoDeEntrada(root, candidates);
    const active = document.activeElement as HTMLElement | null;
    if (active && active !== document.body && root.contains(active) && active.hasAttribute("data-nav")) {
      /** Con foco ya puesto se respeta, salvo con mando desde la barra hacia una vista con entrada. */
      const desdeLaBarra = active.closest("[data-nav-chrome]") !== null;
      if (!(esMando && desdeLaBarra && entrada)) return;
    }
    const primero = entrada ?? candidates[0];
    if (primero) {
      primero.el.focus({ preventScroll: true });
      if (entrada && esMando) aLaVistaEnLaVentana(primero.el);
      scrollNearest(primero.el);
    }
  }, [rootRef]);

  const focusIn = useCallback((dir: Dir) => {
    const root = rootRef.current;
    if (!root) return;

    const candidates = collect(root);
    if (candidates.length === 0) return;

    const active = document.activeElement as HTMLElement | null;
    const current = active && root.contains(active) && active.hasAttribute("data-nav") ? active : null;

    if (!current) {
      const primero = destinoDeEntrada(root, candidates) ?? candidates[0];
      primero.el.focus();
      scrollNearest(primero.el);
      return;
    }

    const from = current.getBoundingClientRect();
    const next = pick(
      from,
      candidates.filter(({ el }) => el !== current),
      dir,
      current.closest("[data-nav-chrome]") !== null,
    );
    if (next) {
      const destino = entradaDeGrupo(next, current);
      destino.focus();
      scrollNearest(destino);
      corregirBajoLaBarra(destino);
    }
  }, [rootRef]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Dentro de un campo, las teclas son de quien escribe salvo las flechas
      // que lo abandonan (ver `saleDelCampo`).
      const target = event.target as HTMLElement | null;
      const typing = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA";

      /** Un diálogo con foco manda: si no, el foco saltaba dos veces y Atrás cerraba diálogo y sección. */
      if (target?.closest?.('[role="dialog"]')) return;

      // Atrás siempre, aunque esté apagado. Escribiendo, Retroceso borra y no sale.
      const esAtras = esTeclaAtras(event) || (event.key === "Backspace" && !typing);

      if (esAtras) {
        event.preventDefault();
        onBack?.();
        return;
      }

      /** Otro ya atendió la tecla: moverlo aquí otra vez era el «doble salto». */
      if (event.defaultPrevented) return;

      /** Dígitos antes de `enabled`: a pantalla completa es donde más se marca. En un campo, nunca. */
      const digito = typing ? null : digitoDeTecla(event);
      if (digito !== null) {
        if (onDigit) {
          event.preventDefault();
          onDigit(digito);
        }
        return;
      }

      if (!enabled) return;
      if (typing && !saleDelCampo(target as HTMLInputElement, event.key)) return;

      switch (event.key) {
        case "ArrowUp":
          event.preventDefault();
          focusIn("up");
          return;
        case "ArrowDown":
          event.preventDefault();
          focusIn("down");
          return;
        case "ArrowLeft":
          event.preventDefault();
          focusIn("left");
          return;
        case "ArrowRight":
          event.preventDefault();
          focusIn("right");
          return;
        default:
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled, focusIn, onBack, onDigit]);

  return { focusIn, focusFirst };
}

/** Marca en <html> mando o puntero: foco visible en la tele sin anillos con el ratón. */
export function useRemoteInput() {
  useEffect(() => {
    const set = (mode: "dpad" | "pointer") => {
      document.documentElement.dataset.input = mode;
    };

    const onKey = (event: KeyboardEvent) => {
      // `?.`: el autorrelleno de Chrome lanza un `keydown` sin `key`.
      if (event.key?.startsWith("Arrow") || event.key === "Enter") set("dpad");
    };
    const onPointer = () => set("pointer");

    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, []);
}
