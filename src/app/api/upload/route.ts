import { getCurrentUser } from "@/lib/auth";
import { carpetaEmpresa } from "@/server/storage";
import { handleUploadRequest } from "@/server/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Subida interna de imágenes (requiere sesión). Se guarda en la carpeta de la empresa de la sesión. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
  return handleUploadRequest(req, carpetaEmpresa(user.empresaId));
}
