import { clientIp } from "@/lib/rate-limit";
import { catalogoPorSlug } from "@/server/publico";
import { carpetaEmpresa } from "@/server/storage";
import { handleUploadRequest, publicUploadAllowed } from "@/server/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Subida pública (comprobantes de pago del catálogo): limitada a 10 por minuto por IP.
 * El gimnasio llega en ?empresa=<slug> y el archivo se guarda en su carpeta.
 */
export async function POST(req: Request) {
  if (!publicUploadAllowed(`upload:${clientIp(req.headers)}`)) {
    return Response.json({ error: "Demasiadas subidas. Espera un minuto e intenta nuevamente." }, { status: 429 });
  }
  const empresa = await catalogoPorSlug(new URL(req.url).searchParams.get("empresa")?.toLowerCase());
  if (!empresa) return Response.json({ error: "Gimnasio no encontrado." }, { status: 404 });
  return handleUploadRequest(req, carpetaEmpresa(empresa.id));
}
