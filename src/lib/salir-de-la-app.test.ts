import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { salirDeLaApp } from "./salir-de-la-app";

const global = globalThis as unknown as Record<string, unknown>;

/** En Node no hay `window`: se apunta a `globalThis` para colgarle lo de cada tele. */
beforeEach(() => {
  global.window = globalThis;
});

afterEach(() => {
  delete global.tizen;
  delete global.webOS;
  delete global.CanalCasaAndroid;
  delete global.window;
});

describe("salirDeLaApp", () => {
  it("en un navegador corriente no cierra nada y lo dice", () => {
    expect(salirDeLaApp()).toBe(false);
  });

  it("en el servidor tampoco intenta nada", () => {
    delete global.window;
    expect(salirDeLaApp()).toBe(false);
  });

  it("en Tizen llama al exit de la aplicación", () => {
    const exit = vi.fn();
    global.tizen = { application: { getCurrentApplication: () => ({ exit }) } };
    expect(salirDeLaApp()).toBe(true);
    expect(exit).toHaveBeenCalledOnce();
  });

  it("en webOS usa platformBack", () => {
    const platformBack = vi.fn();
    global.webOS = { platformBack };
    expect(salirDeLaApp()).toBe(true);
    expect(platformBack).toHaveBeenCalledOnce();
  });

  it("en la cáscara de Android TV usa el puente de la Activity", () => {
    const salir = vi.fn();
    global.CanalCasaAndroid = { salir };
    expect(salirDeLaApp()).toBe(true);
    expect(salir).toHaveBeenCalledOnce();
  });

  it("si Tizen está a medias, sigue probando en vez de reventar", () => {
    // Pasa de verdad: sin el privilegio, `getCurrentApplication` lanza, y sin try/catch Atrás moriría.
    const platformBack = vi.fn();
    global.tizen = {
      application: {
        getCurrentApplication: () => {
          throw new Error("sin privilegio");
        },
      },
    };
    global.webOS = { platformBack };
    expect(salirDeLaApp()).toBe(true);
    expect(platformBack).toHaveBeenCalledOnce();
  });
});
