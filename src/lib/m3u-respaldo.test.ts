import { describe, expect, it } from "vitest";
import { paraAdultos, parseM3uChannels } from "./m3u";

const M3U_DUPLICADA = `#EXTM3U
#EXTINF:-1 tvg-id="ESPN.us" tvg-logo="https://logo.test/espn.png" group-title="Deportes",ESPN HD
https://origen-a.test/espn.m3u8
#EXTINF:-1 tvg-id="ESPN.us" tvg-logo="https://logo.test/espn.png" group-title="Deportes",ESPN FHD
https://origen-b.test/espn.m3u8
#EXTINF:-1 tvg-id="FOX.us" group-title="Deportes",FOX
https://origen-a.test/fox.m3u8
`;

describe("respaldo multi-fuente", () => {
  it("la misma señal con dos URLs sale una vez, con respaldo", () => {
    const canales = parseM3uChannels(M3U_DUPLICADA);
    expect(canales).toHaveLength(2);
    const espn = canales.find((c) => c.name === "ESPN");
    expect(espn?.streamUrl).toBe("https://origen-a.test/espn.m3u8");
    expect(espn?.streamUrlBackup).toBe("https://origen-b.test/espn.m3u8");
  });

  it("sin duplicado no hay clave de respaldo", () => {
    const canales = parseM3uChannels(M3U_DUPLICADA);
    const fox = canales.find((c) => c.name === "FOX");
    expect(fox && "streamUrlBackup" in fox).toBe(false);
  });
});

describe("paraAdultos", () => {
  it("reconoce cómo se escribe en español, con y sin tilde", () => {
    for (const nombre of ["Canal Adultos", "Adult TV", "Cine Erótico", "Porno 24h", "XXX", "Playboy TV", "Noche +18", "18+ Movies", "Zona + 18"]) {
      expect(paraAdultos(nombre, "General"), nombre).toBe(true);
    }
    expect(paraAdultos("Venus", "Adultos")).toBe(true);
  });

  it("no se lleva canales normales", () => {
    for (const nombre of ["Canal 18", "Telemundo 18+1", "Sexto Sentido", "Adulam TV", "Essex TV", "Cadena 3 +1", "TV 2018"]) {
      expect(paraAdultos(nombre, "General"), nombre).toBe(false);
    }
  });
});
