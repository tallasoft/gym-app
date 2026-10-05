import { handlerPlataforma, leerJson } from "@/server/plataforma/auth";
import { crearCotizacion, listarCotizaciones } from "@/server/plataforma/cotizaciones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Cotizaciones (?estado=BORRADOR|ENVIADA|ACEPTADA|RECHAZADA). */
export const GET = handlerPlataforma(async (req) => Response.json({ data: await listarCotizaciones(new URL(req.url)) }));

export const POST = handlerPlataforma(async (req, _ctx, usuario) =>
  Response.json({ data: await crearCotizacion(await leerJson(req), usuario) }, { status: 201 }),
);
