import "server-only";
import { fail } from "@/lib/action";
import { nombreModulo, type CodigoModulo } from "@/lib/modulos";
import { tieneModulo } from "@/server/modulos";

/** Lanza un error de negocio legible si la empresa actual (o la indicada) no tiene el módulo. */
export async function requerirModulo(codigo: CodigoModulo, empresaId?: number) {
  if (!(await tieneModulo(codigo, empresaId))) {
    fail(`Tu plan no incluye ${nombreModulo(codigo)}. Contacta a soporte para activarlo.`);
  }
}
