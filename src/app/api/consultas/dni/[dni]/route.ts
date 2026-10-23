import { consultarDni, TokenConsultaError } from "@/lib/integrations/consulta";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { conModulo } from "@/server/publico";
import { empresaActual } from "@/lib/tenant";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ dni: string }> }) {
  const { dni } = await params;
  if (!/^\d{8}$/.test(dni)) return Response.json({ error: "El DNI debe tener 8 dígitos." }, { status: 400 });
  if (!rateLimit(`consulta:${clientIp(req.headers)}`)) {
    return Response.json({ error: "Demasiadas consultas. Espera un minuto e intenta nuevamente." }, { status: 429 });
  }
  // Solo gimnasios con el módulo de consultas DNI/RUC (usa su propio token de miapi.cloud)
  return conModulo(req, "CONSULTAS", async () => {
    try {
      const r = await consultarDni(dni);
      if (!r.success || !r.nombreCompleto) {
        return Response.json({ success: false, error: "No se encontraron datos para el DNI." }, { status: 404 });
      }
      return Response.json({ success: true, numero: r.numero, nombreCompleto: r.nombreCompleto });
    } catch (e) {
      // Token vencido o inválido: error de configuración del gimnasio, no "sin datos"
      if (e instanceof TokenConsultaError) {
        console.error(`[consultas] token rechazado por el proveedor (empresa ${await empresaActual()})`);
        return Response.json({ error: e.message }, { status: 502 });
      }
      console.error("Consulta DNI", e);
      return Response.json({ error: "El servicio de consulta no está disponible." }, { status: 502 });
    }
  });
}
