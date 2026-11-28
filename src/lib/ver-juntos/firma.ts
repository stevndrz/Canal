import "server-only";
import { createHmac } from "node:crypto";

/** HMAC-SHA256 de Pusher sin su SDK. Fuera de la ruta (solo exporta verbos) y de `sala.ts` (lo importa el navegador). */
export function firmarCanal(secreto: string, socketId: string, canal: string, datosCanal?: string): string {
  // En un canal de presencia, quién eres (`channel_data`) entra en la firma:
  // así Pusher sabe que el nombre que enseña la sala lo puso el servidor.
  const texto = datosCanal === undefined ? `${socketId}:${canal}` : `${socketId}:${canal}:${datosCanal}`;
  return createHmac("sha256", secreto).update(texto).digest("hex");
}

/** Forma del `socket_id` que manda Pusher: siempre «123456.789012». */
export const SOCKET_ID = /^\d{1,20}\.\d{1,20}$/;
