import { handlerPlataforma, leerJson } from "@/server/plataforma/auth";
import { crearUsuarioAdmin } from "@/server/plataforma/empresas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Crea un usuario administrador en la empresa. */
export const POST = handlerPlataforma<Ctx>(async (req, { params }, usuario) =>
  Response.json({ data: await crearUsuarioAdmin(Number((await params).id), await leerJson(req), usuario) }, { status: 201 }),
);
