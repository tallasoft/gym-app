import { z } from "zod";
import { parseISODate } from "@/lib/dates";
import { handlerPlataforma, leerJson } from "@/server/plataforma/auth";
import { generarMensualidades } from "@/server/plataforma/cobranza";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Emite las mensualidades de un mes ({ periodo: "YYYY-MM" }) a las suscripciones activas. Idempotente. */
export const POST = handlerPlataforma(async (req, _ctx, usuario) => {
  const { periodo } = z.object({ periodo: z.string().regex(/^\d{4}-\d{2}$/, "Mes inválido") }).parse(await leerJson(req));
  const creados = await generarMensualidades(parseISODate(`${periodo}-01`)!, usuario);
  return Response.json({ data: { periodo, creados } });
});
