import { publicConfig } from "@/lib/config";
import { serverConfig } from "@/lib/config.server";
import { excedeLimite, identificarCliente, respuestaLimite } from "@/lib/limite-peticiones";
import { SOCKET_ID, firmarCanal } from "@/lib/ver-juntos/firma";
import { CANAL_DE_SALA, ID_APARATO, limpiarNombre } from "@/lib/ver-juntos/sala";

/**
 * Firma la entrada a una sala de «Ver juntos» (Pusher lo exige para `presence-*`).
 * Solo firma canales con forma de sala; play y pausa no pasan por aquí.
 */
export async function POST(request: Request) {
  // Cupo propio: las carátulas y el buscador no pueden dejar a nadie fuera.
  if (excedeLimite(identificarCliente(request), Date.now(), "sala")) return respuestaLimite();

  const clave = publicConfig.pusherKey;
  const secreto = serverConfig().pusherSecreto;
  if (!clave || !secreto) {
    return Response.json(
      { error: "Ver juntos no está configurado: faltan las credenciales de Pusher." },
      { status: 503 },
    );
  }

  // Pusher manda form-urlencoded, con los `params` del cliente al lado.
  let campos: Record<string, string> = {};
  try {
    if ((request.headers.get("content-type") ?? "").includes("application/json")) {
      const cuerpo = (await request.json()) as Record<string, unknown>;
      campos = Object.fromEntries(Object.entries(cuerpo).map(([k, v]) => [k, String(v ?? "")]));
    } else {
      const formulario = await request.formData();
      campos = Object.fromEntries([...formulario.entries()].map(([k, v]) => [k, String(v)]));
    }
  } catch {
    return Response.json({ error: "Petición mal formada." }, { status: 400 });
  }

  const socketId = campos.socket_id ?? "";
  const canal = campos.channel_name ?? "";
  if (!SOCKET_ID.test(socketId)) {
    return Response.json({ error: "socket_id inválido." }, { status: 400 });
  }
  // Sin esto, cualquiera podría pedirnos la firma de un canal arbitrario de
  // la misma cuenta de Pusher.
  if (!CANAL_DE_SALA.test(canal)) {
    return Response.json({ error: "Canal no permitido." }, { status: 403 });
  }
  const id = campos.id ?? "";
  const nombre = limpiarNombre(campos.nombre) || "Alguien";
  if (!ID_APARATO.test(id)) {
    return Response.json({ error: "Falta el id del aparato." }, { status: 400 });
  }

  const datosCanal = JSON.stringify({ user_id: id, user_info: { nombre } });
  return Response.json(
    { auth: `${clave}:${firmarCanal(secreto, socketId, canal, datosCanal)}`, channel_data: datosCanal },
    { headers: { "Cache-Control": "no-store" } },
  );
}
