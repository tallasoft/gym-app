import { clientIp } from "@/lib/rate-limit";
import { handleUploadRequest, publicUploadAllowed } from "@/server/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Subida pública (comprobantes de pago del catálogo): limitada a 10 por minuto por IP. */
export async function POST(req: Request) {
  if (!publicUploadAllowed(`upload:${clientIp(req.headers)}`)) {
    return Response.json({ error: "Demasiadas subidas. Espera un minuto e intenta nuevamente." }, { status: 429 });
  }
  return handleUploadRequest(req);
}
