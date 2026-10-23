import "server-only";
import { cache } from "react";
import { prismaBase } from "@/lib/prisma";
import { empresaActual } from "@/lib/tenant";
import { CODIGOS_MODULO, type CodigoModulo } from "@/lib/modulos";

/**
 * (Sin importar lib/action: lib/auth usa este archivo y lib/action importa lib/auth.
 * Para exigir un módulo en acciones usa requerirModulo de server/requerir-modulo.ts.)
 *
 * Módulos activos de una empresa = módulos de su plan, más los activados para ella,
 * menos los desactivados para ella (empresa_modulos). Cacheado por request.
 */
export const modulosDeEmpresa = cache(async (empresaId: number): Promise<CodigoModulo[]> => {
  const empresa = await prismaBase.empresa.findUnique({
    where: { id: empresaId },
    select: {
      plan: { select: { modulos: { select: { moduloCodigo: true } } } },
      modulos: { select: { moduloCodigo: true, activo: true } },
    },
  });
  if (!empresa) return [];
  const activos = new Set<string>(empresa.plan.modulos.map((m) => m.moduloCodigo));
  for (const m of empresa.modulos) {
    if (m.activo) activos.add(m.moduloCodigo);
    else activos.delete(m.moduloCodigo);
  }
  return CODIGOS_MODULO.filter((c) => activos.has(c));
});

export async function tieneModulo(codigo: CodigoModulo, empresaId?: number) {
  return (await modulosDeEmpresa(empresaId ?? (await empresaActual()))).includes(codigo);
}
