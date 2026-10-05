import "server-only";
import { prismaBase } from "@/lib/prisma";
import { empresaActualOpcional, runWithEmpresa } from "@/lib/tenant";
import { tieneModulo } from "@/server/modulos";
import type { CodigoModulo } from "@/lib/modulos";

/** Empresa activa por su código público (slug), o null. */
export function empresaPorSlug(slug: string | null | undefined) {
  if (!slug || !/^[a-z0-9-]{2,60}$/.test(slug)) return Promise.resolve(null);
  return prismaBase.empresa.findFirst({
    where: { slug, activo: true },
    select: { id: true, slug: true, nombre: true, logoUrl: true, telefono: true, direccion: true },
  });
}

/** Empresa activa con el módulo de tienda online / catálogo, o null (catálogo no disponible). */
export async function catalogoPorSlug(slug: string | null | undefined) {
  const empresa = await empresaPorSlug(slug);
  return empresa && (await tieneModulo("CATALOGO", empresa.id)) ? empresa : null;
}

/**
 * Ejecuta un handler público (catálogo, consultas) dentro del contexto de la empresa
 * indicada en `?empresa=<slug>`. Responde 404 si la empresa no existe o está suspendida.
 */
export async function conEmpresaPublica(req: Request, fn: () => Promise<Response>, slugBody?: string | null): Promise<Response> {
  const slug = slugBody ?? new URL(req.url).searchParams.get("empresa");
  const empresa = await catalogoPorSlug(slug?.toLowerCase());
  if (!empresa) return Response.json({ error: "Gimnasio no encontrado." }, { status: 404 });
  return runWithEmpresa(empresa.id, fn);
}

/**
 * Ejecuta un servicio que depende de un módulo del plan (ej. consultas DNI/RUC) en el contexto
 * del gimnasio: el de la sesión (panel del gimnasio) o el de `?empresa=<slug>` (catálogo público).
 * 400 sin gimnasio, 403 si su plan no incluye el módulo.
 */
export async function conModulo(req: Request, modulo: CodigoModulo, fn: () => Promise<Response>): Promise<Response> {
  const id =
    (await empresaActualOpcional()) ?? (await empresaPorSlug(new URL(req.url).searchParams.get("empresa")?.toLowerCase()))?.id;
  if (!id) return Response.json({ error: "Gimnasio no indicado." }, { status: 400 });
  if (!(await tieneModulo(modulo, id))) {
    return Response.json({ error: "Este servicio no está incluido en el plan del gimnasio." }, { status: 403 });
  }
  return runWithEmpresa(id, fn);
}
