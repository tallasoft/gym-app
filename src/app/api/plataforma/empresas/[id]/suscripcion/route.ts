import { handlerPlataforma, leerJson } from "@/server/plataforma/auth";
import { guardarSuscripcion, obtenerSuscripcion } from "@/server/plataforma/cobranza";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Condiciones de cobro de la empresa (o la sugerencia según su plan si aún no tiene). */
export const GET = handlerPlataforma<Ctx>(async (_req, { params }) =>
  Response.json({ data: await obtenerSuscripcion(Number((await params).id)) }),
);

/** Guarda mensualidad, IGV, día de cobro, días de crédito, inicio y estado. */
export const PATCH = handlerPlataforma<Ctx>(async (req, { params }, usuario) =>
  Response.json({ data: await guardarSuscripcion(Number((await params).id), await leerJson(req), usuario) }),
);
