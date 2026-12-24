import { describe, expect, it } from "vitest";
import { vistaDeLaUrl } from "./vista-de-la-url";

describe("vistaDeLaUrl", () => {
  it("acepta las pantallas que hay", () => {
    for (const vista of ["home", "canales", "buscar", "fuente", "ajustes"]) {
      expect(vistaDeLaUrl(vista)).toBe(vista);
    }
  });

  it("lo que no existe es como no pedir nada", () => {
    for (const raro of [null, "", "livetv", "CANALES", "player", "toString", "canales,home"]) {
      expect(vistaDeLaUrl(raro)).toBeNull();
    }
  });
});
