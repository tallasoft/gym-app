import { handlerPlataforma } from "@/server/plataforma/auth";
import { generarAcceso } from "@/server/plataforma/empresas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Genera un enlace de acceso directo de un solo uso (60 s) para entrar a la empresa. */
export const POST = handlerPlataforma<Ctx>(async (_req, { params }, usuario) =>
  Response.json({ data: await generarAcceso(Number((await params).id), usuario) }),
);
