import { getCurrentUser } from "@/lib/auth";
import { handleUploadRequest } from "@/server/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Subida interna de imágenes (requiere sesión). */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
  return handleUploadRequest(req);
}
