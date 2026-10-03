import { handlerPlataforma } from "@/server/plataforma/auth";
import { listarProductos } from "@/server/plataforma/datos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Productos del gimnasio (?q=&estado=ACTIVO|INACTIVO&page=), solo lectura. */
export const GET = handlerPlataforma<Ctx>(async (req, { params }) =>
  Response.json(await listarProductos(Number((await params).id), new URL(req.url))),
);
