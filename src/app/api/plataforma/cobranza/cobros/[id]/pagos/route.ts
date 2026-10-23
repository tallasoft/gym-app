import { handlerPlataforma, leerJson } from "@/server/plataforma/auth";
import { registrarPago } from "@/server/plataforma/cobranza";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Registra un pago (total o parcial): { fecha, monto, metodo, referencia?, notas? }. */
export const POST = handlerPlataforma<Ctx>(async (req, { params }, usuario) =>
  Response.json({ data: await registrarPago(Number((await params).id), await leerJson(req), usuario) }, { status: 201 }),
);
