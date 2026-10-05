import { consultarRuc } from "@/lib/integrations/consulta";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { conModulo } from "@/server/publico";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ ruc: string }> }) {
  const { ruc } = await params;
  if (!/^\d{11}$/.test(ruc)) return Response.json({ error: "El RUC debe tener 11 dígitos." }, { status: 400 });
  if (!rateLimit(`consulta:${clientIp(req.headers)}`)) {
    return Response.json({ error: "Demasiadas consultas. Espera un minuto e intenta nuevamente." }, { status: 429 });
  }
  // Solo gimnasios con el módulo de consultas DNI/RUC (usa su propio token de miapi.cloud)
  return conModulo(req, "CONSULTAS", async () => {
    try {
      const r = await consultarRuc(ruc);
      if (!r.success || !(r.razonSocial || r.nombreCompleto)) {
        return Response.json({ success: false, error: "No se encontraron datos para el RUC." }, { status: 404 });
      }
      return Response.json(r);
    } catch (e) {
      console.error("Consulta RUC", e);
      return Response.json({ error: "El servicio de consulta no está disponible." }, { status: 502 });
    }
  });
}
