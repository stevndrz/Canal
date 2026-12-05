/**
 * PiP por la vía estándar o la de WebKit (iPhone); el botón solo sale si alguna existe.
 * En la app instalada de iOS no hay PiP aunque diga que sí (WebKit 303885): `pipVetadaPorIOS`.
 */

/** Lo que se usa de un `<video>`, incluidas las extensiones de WebKit. */
export interface VideoPip {
  requestPictureInPicture?: () => Promise<unknown>;
  disablePictureInPicture?: boolean;
  webkitSupportsPresentationMode?: (modo: string) => boolean;
  webkitSetPresentationMode?: (modo: string) => void;
  webkitPresentationMode?: string;
}

/** Lo que se usa del `document`. */
export interface DocumentoPip {
  pictureInPictureEnabled?: boolean;
  pictureInPictureElement?: unknown;
  exitPictureInPicture?: () => Promise<void>;
}

function estandar(video: VideoPip, doc: DocumentoPip): boolean {
  return (
    doc.pictureInPictureEnabled === true &&
    typeof video.requestPictureInPicture === "function" &&
    video.disablePictureInPicture !== true
  );
}

function deWebkit(video: VideoPip): boolean {
  return (
    typeof video.webkitSupportsPresentationMode === "function" &&
    typeof video.webkitSetPresentationMode === "function" &&
    video.webkitSupportsPresentationMode("picture-in-picture")
  );
}

/** Lo que hace falta saber del aparato para el caso de iOS. */
export interface AparatoPip {
  userAgent: string;
  maxTouchPoints: number;
  /** `navigator.standalone`: solo existe en iOS, `true` en la app instalada. */
  standalone?: boolean;
  /** `(display-mode: standalone)`: la app abierta desde su icono. */
  instalada: boolean;
}

/** App instalada en iPhone/iPad: ahí iOS rechaza PiP y deja el vídeo en pausa. El iPad dice ser un Mac táctil. */
export function pipVetadaPorIOS(aparato: AparatoPip): boolean {
  const esIOS =
    /iPhone|iPad|iPod/.test(aparato.userAgent) || (/Macintosh/.test(aparato.userAgent) && aparato.maxTouchPoints > 1);
  return esIOS && (aparato.standalone === true || aparato.instalada);
}

/** ¿Este navegador sabe poner este vídeo en imagen en imagen? */
export function soportaImagenEnImagen(video: VideoPip | null, doc: DocumentoPip): boolean {
  if (!video) return false;
  return estandar(video, doc) || deWebkit(video);
}

/** ¿Está ahora mismo este vídeo en imagen en imagen? */
export function estaEnImagenEnImagen(video: VideoPip | null, doc: DocumentoPip): boolean {
  if (!video) return false;
  return doc.pictureInPictureElement === video || video.webkitPresentationMode === "picture-in-picture";
}

/** Desde el gesto y con metadatos. En Safari, WebKit primero y en el mismo turno: tras un `await` ya no hay gesto. */
export async function alternarImagenEnImagen(video: VideoPip, doc: DocumentoPip): Promise<void> {
  if (estaEnImagenEnImagen(video, doc)) {
    if (doc.pictureInPictureElement === video && doc.exitPictureInPicture) await doc.exitPictureInPicture();
    else video.webkitSetPresentationMode?.("inline");
    return;
  }

  if (deWebkit(video)) {
    video.webkitSetPresentationMode?.("picture-in-picture");
    return;
  }

  if (estandar(video, doc)) await video.requestPictureInPicture?.();
}

/** Los eventos tras los que hay que volver a mirar soporte y estado. */
export const EVENTOS_PIP = [
  "enterpictureinpicture",
  "leavepictureinpicture",
  "webkitpresentationmodechanged",
  // El soporte de WebKit depende de lo cargado: se mira de nuevo al llegar.
  "loadedmetadata",
  "emptied",
] as const;
