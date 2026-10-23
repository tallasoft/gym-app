import { handlerPlataforma, leerJson } from "@/server/plataforma/auth";
import { anularPago } from "@/server/plataforma/cobranza";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; pagoId: string }> };

/** Anula un pago ({ motivo }); el registro se conserva para la trazabilidad. */
export const PATCH = handlerPlataforma<Ctx>(async (req, { params }, usuario) => {
  const { id, pagoId } = await params;
  return Response.json({ data: await anularPago(Number(id), Number(pagoId), await leerJson(req), usuario) });
});
