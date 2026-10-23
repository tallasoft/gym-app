import { handlerPlataforma, leerJson } from "@/server/plataforma/auth";
import { actualizarCotizacion, detalleCotizacion, eliminarCotizacion } from "@/server/plataforma/cotizaciones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handlerPlataforma<Ctx>(async (_req, { params }) => Response.json({ data: await detalleCotizacion(Number((await params).id)) }));

/** Editar (cotización completa) o solo cambiar estado ({ estado: "ENVIADA" | "RECHAZADA" | "BORRADOR" }). */
export const PATCH = handlerPlataforma<Ctx>(async (req, { params }) =>
  Response.json({ data: await actualizarCotizacion(Number((await params).id), await leerJson(req)) }),
);

/** Elimina una cotización no aceptada. */
export const DELETE = handlerPlataforma<Ctx>(async (_req, { params }) => Response.json({ data: await eliminarCotizacion(Number((await params).id)) }));
