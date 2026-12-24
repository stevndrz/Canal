import { afterEach, describe, expect, it, vi } from "vitest";
import { hayRed } from "./hay-red";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("hayRed", () => {
  it("hay red si el servidor contesta, aunque sea con un error", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 500 }));
    await expect(hayRed()).resolves.toBe(true);
  });

  it("no la hay si la petición no sale", async () => {
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("Failed to fetch")));
    await expect(hayRed()).resolves.toBe(false);
  });

  it("no se queda esperando para siempre a una red que no contesta", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    const respuesta = hayRed(6000);
    await vi.advanceTimersByTimeAsync(6000);
    await expect(respuesta).resolves.toBe(false);
  });
});
