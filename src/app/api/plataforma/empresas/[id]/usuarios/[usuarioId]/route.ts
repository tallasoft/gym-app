import { handlerPlataforma, leerJson } from "@/server/plataforma/auth";
import { actualizarUsuario } from "@/server/plataforma/empresas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; usuarioId: string }> };

/** Restablece contraseña / PIN o activa / desactiva un usuario de la empresa. */
export const PATCH = handlerPlataforma<Ctx>(async (req, { params }, usuario) => {
  const { id, usuarioId } = await params;
  return Response.json({ data: await actualizarUsuario(Number(id), Number(usuarioId), await leerJson(req), usuario) });
});
