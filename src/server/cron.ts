import "server-only";
import { prismaBase } from "@/lib/prisma";
import { runWithEmpresa } from "@/lib/tenant";

/**
 * Ejecuta una tarea programada en cada empresa activa, aislando errores:
 * si una empresa falla, las demás se procesan igual.
 */
export async function porCadaEmpresa<T>(tarea: () => Promise<T>) {
  const empresas = await prismaBase.empresa.findMany({ where: { activo: true }, select: { id: true, slug: true } });
  const resultados: { empresa: string; ok: boolean; resultado?: T; error?: string }[] = [];
  for (const e of empresas) {
    try {
      resultados.push({ empresa: e.slug, ok: true, resultado: await runWithEmpresa(e.id, tarea) });
    } catch (err) {
      console.error(`[cron] empresa ${e.slug}`, err);
      resultados.push({ empresa: e.slug, ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return resultados;
}
