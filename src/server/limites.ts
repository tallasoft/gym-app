import "server-only";
import { prismaBase } from "@/lib/prisma";
import { fail } from "@/lib/action";
import { empresaActual } from "@/lib/tenant";

export type RecursoLimitado = "socios" | "usuarios";

const ETIQUETA: Record<RecursoLimitado, string> = {
  socios: "socios activos",
  usuarios: "usuarios activos",
};

/** Cantidad actual de un recurso que cuenta para el límite del plan. */
function contar(recurso: RecursoLimitado, empresaId: number) {
  return recurso === "socios"
    ? prismaBase.socio.count({ where: { empresaId, estado: "ACTIVO" } })
    : prismaBase.usuario.count({ where: { empresaId, activo: true } });
}

/** Uso actual frente a los límites del plan de la empresa (null = ilimitado). */
export async function usoDelPlan(empresaId: number) {
  const e = await prismaBase.empresa.findUnique({
    where: { id: empresaId },
    select: { plan: { select: { codigo: true, nombre: true, maxSocios: true, maxUsuarios: true } } },
  });
  if (!e) return null;
  const [socios, usuarios] = await Promise.all([contar("socios", empresaId), contar("usuarios", empresaId)]);
  return {
    plan: e.plan,
    socios: { usados: socios, maximo: e.plan.maxSocios },
    usuarios: { usados: usuarios, maximo: e.plan.maxUsuarios },
  };
}

/**
 * Verifica que la empresa pueda sumar `cantidad` unidades del recurso sin superar el límite
 * de su plan. Lanza un error de negocio legible si no puede.
 */
export async function verificarLimite(recurso: RecursoLimitado, opciones: { empresaId?: number; cantidad?: number } = {}) {
  const empresaId = opciones.empresaId ?? (await empresaActual());
  const e = await prismaBase.empresa.findUnique({
    where: { id: empresaId },
    select: { plan: { select: { nombre: true, maxSocios: true, maxUsuarios: true } } },
  });
  if (!e) fail("Empresa no encontrada.");
  const maximo = recurso === "socios" ? e.plan.maxSocios : e.plan.maxUsuarios;
  if (maximo === null) return;
  const usados = await contar(recurso, empresaId);
  if (usados + (opciones.cantidad ?? 1) > maximo) {
    fail(`El plan ${e.plan.nombre} permite hasta ${maximo} ${ETIQUETA[recurso]} (actualmente ${usados}). Contacta a soporte para ampliar tu plan.`);
  }
}
