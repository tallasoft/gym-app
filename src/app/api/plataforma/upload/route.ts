import { prismaBase } from "@/lib/prisma";
import { handlerPlataforma } from "@/server/plataforma/auth";
import { CARPETA_PLATAFORMA, carpetaEmpresa } from "@/server/storage";
import { handleUploadRequest } from "@/server/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Subida de imágenes desde el panel (logos de empresas). Devuelve { url: "/api/uploads/…" }.
 * Con ?empresaId=<id> se guarda en la carpeta de esa empresa; sin él (empresa nueva) va a
 * `plataforma/` y se reubica en la carpeta de la empresa al crearla o actualizarla.
 */
export const POST = handlerPlataforma(async (req) => {
  const param = new URL(req.url).searchParams.get("empresaId");
  if (!param) return handleUploadRequest(req, CARPETA_PLATAFORMA);
  const id = /^\d{1,9}$/.test(param) ? Number(param) : 0;
  const empresa = id ? await prismaBase.empresa.findUnique({ where: { id }, select: { id: true } }) : null;
  if (!empresa) return Response.json({ error: "Empresa no encontrada." }, { status: 404 });
  return handleUploadRequest(req, carpetaEmpresa(empresa.id));
});
