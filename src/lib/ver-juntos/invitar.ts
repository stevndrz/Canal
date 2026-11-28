/** Enlace de invitación, texto para compartir y trazo del QR; puro, el navegador lo toca la vista. */

/** `https://…/?sala=8047`: lo abre `dashboard.tsx` en Mi enlace, y `fuente-view.tsx` entra. */
export function enlaceDeSala(origen: string, codigo: string): string {
  return `${origen.replace(/\/+$/, "")}/?sala=${codigo}`;
}

export function textoDeInvitacion(titulo: string | undefined, codigo: string): string {
  return titulo ? `Veamos «${titulo}» juntos en CanalCasa. Sala ${codigo}.` : `Entra a mi sala de CanalCasa: ${codigo}.`;
}

/** Zona tranquila de 4 módulos o muchas cámaras no leen; un rectángulo por tirada, menos nodos. */
export function trazoDeQr(oscuro: (fila: number, columna: number) => boolean, modulos: number, margen = 4): { lado: number; d: string } {
  let d = "";
  for (let f = 0; f < modulos; f++) {
    let desde = -1;
    for (let c = 0; c <= modulos; c++) {
      const es = c < modulos && oscuro(f, c);
      if (es && desde < 0) desde = c;
      else if (!es && desde >= 0) {
        d += `M${desde + margen} ${f + margen}h${c - desde}v1h-${c - desde}z`;
        desde = -1;
      }
    }
  }
  return { lado: modulos + margen * 2, d };
}
