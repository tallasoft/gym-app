import { handlerPlataforma, leerJson } from "@/server/plataforma/auth";
import { actualizarCobro, detalleCobro } from "@/server/plataforma/cobranza";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Cobro con sus pagos y su trazabilidad. */
export const GET = handlerPlataforma<Ctx>(async (_req, { params }) => Response.json({ data: await detalleCobro(Number((await params).id)) }));

/** Cambiar vencimiento ({ fechaVencimiento, motivo }) o anular ({ anular: true, motivo }). */
export const PATCH = handlerPlataforma<Ctx>(async (req, { params }, usuario) =>
  Response.json({ data: await actualizarCobro(Number((await params).id), await leerJson(req), usuario) }),
);
