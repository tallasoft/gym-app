"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { fail, run } from "@/lib/action";
import { nowLocal } from "@/lib/dates";
import { round2 } from "@/lib/utils";
import { empresaActual } from "@/lib/tenant";

const planSchema = z
  .object({
    nombre: z.string().trim().min(3, "El nombre debe tener al menos 3 caracteres").max(100, "El nombre es demasiado largo"),
    precio: z.coerce
      .number({ message: "Ingresa el precio" })
      .gt(0, "El precio debe ser mayor a cero")
      .max(10000, "El precio no puede superar S/ 10,000"),
    duracionDias: z.coerce
      .number({ message: "Ingresa la duración" })
      .int("La duración debe ser un número entero de días")
      .min(1, "La duración mínima es 1 día")
      .max(1825, "La duración máxima es 5 años"),
    frecuenciaCobroDias: z.coerce.number().int().min(0).nullable().optional(),
    precioCuota: z.coerce
      .number({ message: "El precio de la cuota es inválido" })
      .min(0, "El precio de la cuota no puede ser negativo")
      .nullable()
      .optional(),
    descripcion: z
      .string()
      .trim()
      .max(255, "La descripción es demasiado larga")
      .optional()
      .nullable()
      .transform((v) => (v ? v : null)),
    permiteCongelamiento: z.boolean(),
    mostrarEnCatalogo: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const f = v.frecuenciaCobroDias ?? 0;
    if (f > 0) {
      if (![7, 14, 30].includes(f)) {
        ctx.addIssue({ code: "custom", message: "Frecuencia de cobro inválida", path: ["frecuenciaCobroDias"] });
      }
      if (f >= v.duracionDias) {
        ctx.addIssue({
          code: "custom",
          message: "La frecuencia de cobro debe ser menor que la duración del plan",
          path: ["frecuenciaCobroDias"],
        });
      }
      if (v.precioCuota == null || !(v.precioCuota > 0)) {
        ctx.addIssue({ code: "custom", message: "Ingresa el precio de cada cuota", path: ["precioCuota"] });
      } else if (v.precioCuota > v.precio) {
        ctx.addIssue({ code: "custom", message: "La cuota no puede ser mayor al precio total", path: ["precioCuota"] });
      }
    }
  });

export type PlanInput = z.input<typeof planSchema>;

function toData(d: z.output<typeof planSchema>) {
  const f = d.frecuenciaCobroDias ?? 0;
  return {
    nombre: d.nombre,
    precio: round2(d.precio),
    duracionDias: d.duracionDias,
    frecuenciaCobroDias: f > 0 ? f : null,
    precioCuota: f > 0 && d.precioCuota ? round2(d.precioCuota) : null,
    descripcion: d.descripcion,
    permiteCongelamiento: d.permiteCongelamiento,
    mostrarEnCatalogo: d.mostrarEnCatalogo,
  };
}

async function validarNombre(nombre: string, excludeId?: number) {
  const dup = await prisma.membresia.findFirst({
    where: { nombre, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
  if (dup) fail(`Ya existe un plan con el nombre "${nombre}".`);
}

function revalidar() {
  revalidatePath("/planes");
  revalidatePath("/suscripciones");
  revalidatePath("/catalogo");
}

export async function crearPlan(input: PlanInput) {
  return run(async () => {
    const user = await requireUser("membresias:crear");
    const d = planSchema.parse(input);
    await validarNombre(d.nombre);
    await prisma.membresia.create({
      data: { empresaId: await empresaActual(), ...toData(d), estado: "DISPONIBLE", creadoPor: user.username, fechaCreacion: nowLocal() },
    });
    revalidar();
  });
}

export async function actualizarPlan(id: number, input: PlanInput) {
  return run(async () => {
    const user = await requireUser("membresias:editar");
    const d = planSchema.parse(input);
    const actual = await prisma.membresia.findUnique({ where: { id }, select: { id: true } });
    if (!actual) fail("Plan no encontrado.");
    await validarNombre(d.nombre, id);
    await prisma.membresia.update({
      where: { id },
      data: { ...toData(d), modificadoPor: user.username, fechaModificacion: nowLocal() },
    });
    revalidar();
  });
}

/** Archiva (OCULTO) o restaura (DISPONIBLE) un plan. Las suscripciones existentes no se ven afectadas. */
export async function setEstadoPlan(id: number, estado: "DISPONIBLE" | "OCULTO") {
  return run(async () => {
    const user = await requireUser(estado === "OCULTO" ? "membresias:eliminar" : "membresias:editar");
    const e = z.enum(["DISPONIBLE", "OCULTO"]).parse(estado);
    const actual = await prisma.membresia.findUnique({ where: { id }, select: { id: true } });
    if (!actual) fail("Plan no encontrado.");
    await prisma.membresia.update({
      where: { id },
      data: {
        estado: e,
        ...(e === "OCULTO" ? { mostrarEnCatalogo: false } : {}),
        modificadoPor: user.username,
        fechaModificacion: nowLocal(),
      },
    });
    revalidar();
  });
}
