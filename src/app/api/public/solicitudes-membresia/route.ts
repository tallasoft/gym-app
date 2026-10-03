import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { crearSolicitudMembresia } from "@/server/solicitudes";
import { conEmpresaPublica } from "@/server/publico";
import { clienteSchema, errorResponse, readJson, validarComprobante } from "../solicitud-schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = clienteSchema.extend({
  membresiaId: z.coerce.number().int().positive("Selecciona un plan"),
});

export async function POST(req: Request) {
  if (!rateLimit(`solicitud:${clientIp(req.headers)}`)) {
    return Response.json({ error: "Demasiadas solicitudes. Espera un minuto e intenta nuevamente." }, { status: 429 });
  }
  // La empresa (gimnasio) llega en ?empresa=<slug>
  return conEmpresaPublica(req, async () => {
    try {
      const d = schema.parse(await readJson(req));
      await validarComprobante(d.comprobanteUrl);
      const sol = await crearSolicitudMembresia(d);
      return Response.json({ id: sol.id, codigo: `SOL-${sol.id}` }, { status: 201 });
    } catch (e) {
      return errorResponse(e);
    }
  });
}
