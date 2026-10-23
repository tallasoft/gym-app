import { handlerPlataforma, leerJson } from "@/server/plataforma/auth";
import { aceptarCotizacion } from "@/server/plataforma/cotizaciones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Acepta la cotización: suscripción de la empresa, cobro inicial y 1ra mensualidad. */
export const POST = handlerPlataforma<Ctx>(async (req, { params }, usuario) =>
  Response.json({ data: await aceptarCotizacion(Number((await params).id), await leerJson(req), usuario) }),
);
