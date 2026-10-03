import "server-only";
import { z } from "zod";
import { prismaBase } from "@/lib/prisma";
import { fail } from "@/lib/action";
import { num } from "@/lib/serialize";

const limite = z
  .number()
  .int("El límite debe ser un número entero")
  .positive("El límite debe ser mayor a cero")
  .nullable(); // null = ilimitado

const planSchema = z.object({
  codigo: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_]{2,30}$/, "El código solo puede tener mayúsculas, números y guion bajo (ej. PRO_ANUAL)"),
  nombre: z.string().trim().min(2, "Ingresa el nombre del plan").max(100),
  descripcion: z
    .string()
    .trim()
    .max(255)
    .nullish()
    .transform((v) => (v ? v : null)),
  precioMensual: z.number().min(0, "El precio no puede ser negativo").max(100000),
  maxSocios: limite.optional(),
  maxUsuarios: limite.optional(),
  activo: z.boolean().optional(),
});

export async function crearPlan(input: unknown) {
  const d = planSchema.parse(input);
  if (await prismaBase.planPlataforma.findUnique({ where: { codigo: d.codigo } })) fail(`Ya existe un plan con el código ${d.codigo}.`);
  const p = await prismaBase.planPlataforma.create({
    data: {
      codigo: d.codigo,
      nombre: d.nombre,
      descripcion: d.descripcion,
      precioMensual: d.precioMensual,
      maxSocios: d.maxSocios ?? null,
      maxUsuarios: d.maxUsuarios ?? null,
      activo: d.activo ?? true,
    },
  });
  return { ...p, precioMensual: num(p.precioMensual) };
}

/**
 * Edita un plan. El código no cambia (es la referencia estable que usan las integraciones).
 * Bajar un límite por debajo del uso actual no elimina datos: solo impide agregar más.
 */
export async function actualizarPlan(id: number, input: unknown) {
  const d = planSchema.omit({ codigo: true }).partial().parse(input);
  const actual = await prismaBase.planPlataforma.findUnique({ where: { id } });
  if (!actual) fail("Plan no encontrado.");
  const p = await prismaBase.planPlataforma.update({ where: { id }, data: d });
  return { ...p, precioMensual: num(p.precioMensual) };
}
