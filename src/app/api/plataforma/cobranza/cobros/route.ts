import { handlerPlataforma, leerJson } from "@/server/plataforma/auth";
import { crearCobro, listarCobros } from "@/server/plataforma/cobranza";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Cobros (?estado=PENDIENTE|VENCIDO|PAGADO|ANULADO|TODOS&empresaId=&concepto=&mes=YYYY-MM&q=&page=). */
export const GET = handlerPlataforma(async (req) => Response.json(await listarCobros(new URL(req.url))));

/** Cobro manual (implementación, servicio u otro). */
export const POST = handlerPlataforma(async (req, _ctx, usuario) =>
  Response.json({ data: await crearCobro(await leerJson(req), usuario) }, { status: 201 }),
);
