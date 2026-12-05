"use client";

import { useCallback, useEffect, useState } from "react";

/** Set en `localStorage` (favoritos, recientes, «Mi lista»); `string` para claves como `"movie-tmdb-550"`. */
export function usePersistedSet<T extends string | number = number>(key: string) {
  const [ids, setIds] = useState<Set<T>>(new Set());

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      // localStorage no existe en el render de servidor, así que la
      // hidratación inicial solo puede ocurrir después del montaje.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setIds(new Set(JSON.parse(raw) as T[]));
    } catch {
      /* almacenamiento bloqueado (modo privado en webOS) */
    }
  }, [key]);

  const persist = useCallback(
    (next: Set<T>) => {
      setIds(next);
      try {
        window.localStorage.setItem(key, JSON.stringify([...next]));
      } catch {
        /* sin persistencia: la sesión sigue funcionando */
      }
    },
    [key],
  );

  const toggle = useCallback(
    (id: T) => {
      setIds((current) => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        try {
          window.localStorage.setItem(key, JSON.stringify([...next]));
        } catch {}
        return next;
      });
    },
    [key],
  );

  const clear = useCallback(() => persist(new Set()), [persist]);

  return { ids, toggle, clear };
}

/**
 * JSON guardado en el aparato. Fusiona con el valor inicial al leer: lo guardado por una
 * versión vieja no trae las claves nuevas.
 */
export function usePersistedJson<T extends object>(key: string, inicial: T) {
  const [valor, setValor] = useState<T>(inicial);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return;
      const guardado = JSON.parse(raw) as Partial<T>;
      // Solo un objeto: si lo guardado es un número o una cadena —basura de
      // otra versión, u otra pestaña— se ignora en vez de reventar el render.
      if (!guardado || typeof guardado !== "object" || Array.isArray(guardado)) return;
      // localStorage no existe en el render de servidor: la hidratación real
      // solo puede ocurrir después del montaje.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setValor({ ...inicial, ...guardado });
    } catch {
      /* almacenamiento bloqueado (modo privado en webOS) */
    }
    // `inicial` es constante del módulo; como dependencia invitaría a pasar objetos en línea.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  /** Parche o función, como `setState`: los caídos son lee-modifica-escribe y un parche usaría una copia vieja. */
  const guardar = useCallback(
    (parche: Partial<T> | ((actual: T) => Partial<T>)) => {
      setValor((actual) => {
        const cambios = typeof parche === "function" ? parche(actual) : parche;

        /** Sin cambios, el mismo objeto: si no, cada llamada repintaba la app y escribía en disco. */
        const igual = Object.keys(cambios).every(
          (clave) => actual[clave as keyof T] === cambios[clave as keyof T],
        );
        if (igual) return actual;

        const siguiente = { ...actual, ...cambios };
        try {
          window.localStorage.setItem(key, JSON.stringify(siguiente));
        } catch {
          /* sin persistencia: la sesión sigue funcionando */
        }
        return siguiente;
      });
    },
    [key],
  );

  return [valor, guardar] as const;
}
