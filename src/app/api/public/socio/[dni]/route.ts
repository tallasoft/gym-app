import { prisma } from "@/lib/prisma";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Autocompletado del checkout del catálogo. Devuelve datos del socio (nombre, teléfono, email)
 * para autocompletar el formulario de compra.
 */
export async function GET(req: Request, { params }: { params: Promise<{ dni: string }> }) {
  const { dni } = await params;
  if (!/^\d{8}$/.test(dni)) return Response.json({ error: "El DNI debe tener 8 dígitos." }, { status: 400 });
  if (!rateLimit(`public-socio:${clientIp(req.headers)}`)) {
    return Response.json({ error: "Demasiadas consultas. Espera un minuto e intenta nuevamente." }, { status: 429 });
  }
  const socio = await prisma.socio.findUnique({
    where: { dni },
    select: { nombreCompleto: true, telefono: true, email: true },
  });
  if (!socio) return Response.json({ error: "No encontrado" }, { status: 404 });
  return Response.json({
    nombreCompleto: socio.nombreCompleto,
    telefono: socio.telefono ?? "",
    email: socio.email ?? "",
  });
}
