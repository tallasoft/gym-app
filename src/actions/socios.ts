"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, requireUser } from "@/lib/auth";
import { fail, run } from "@/lib/action";
import { nowLocal, parseISODate, today } from "@/lib/dates";
import { dniSchema } from "@/lib/validation";
import { MAX_MUESTRAS_ROSTRO } from "@/lib/rostro";
import { empresaActual } from "@/lib/tenant";
import { verificarLimite } from "@/server/limites";
import { registrarHistorialEstadoSocio } from "@/server/socios-historial";

/** Búsqueda rápida de socios por nombre o DNI (paleta de comandos y selectores). */
export async function buscarSociosRapido(q: string, soloActivos = false) {
  const user = await getCurrentUser();
  if (!user?.permisos.includes("socios:ver")) return [];
  const term = q.trim();
  if (term.length < 2) return [];
  return prisma.socio.findMany({
    where: {
      OR: [{ nombreCompleto: { contains: term, mode: "insensitive" } }, { dni: { startsWith: term } }],
      ...(soloActivos ? { estado: "ACTIVO" as const } : {}),
    },
    select: { id: true, nombreCompleto: true, dni: true, ruc: true, razonSocial: true, estado: true, telefono: true, email: true },
    take: 8,
    orderBy: { nombreCompleto: "asc" },
  });
}

// ───────────────────────────── CRUD de socios ─────────────────────────────

/** Texto opcional: cadenas vacías → null. */
const opt = (schema: z.ZodString) =>
  z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? v : null))
    .pipe(schema.nullable());

const socioSchema = z
  .object({
    nombreCompleto: z
      .string()
      .trim()
      .min(3, "Ingresa el nombre completo")
      .max(150, "El nombre es demasiado largo")
      .regex(/^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]+$/, "El nombre solo debe contener letras"),
    dni: dniSchema,
    ruc: opt(z.string().regex(/^(10|20)\d{9}$/, "El RUC debe tener 11 dígitos y empezar con 10 o 20")),
    razonSocial: opt(z.string().max(200, "La razón social es demasiado larga")),
    telefono: opt(z.string().regex(/^\d{9}$/, "El teléfono debe tener 9 dígitos")),
    email: opt(z.string().email("Correo electrónico inválido").max(150)),
    fechaNacimiento: opt(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de nacimiento inválida")),
  })
  .superRefine((v, ctx) => {
    if (v.fechaNacimiento) {
      const fn = parseISODate(v.fechaNacimiento);
      const hoy = today();
      if (!fn) {
        ctx.addIssue({ code: "custom", message: "Fecha de nacimiento inválida", path: ["fechaNacimiento"] });
        return;
      }
      let edad = hoy.getUTCFullYear() - fn.getUTCFullYear();
      const m = hoy.getUTCMonth() - fn.getUTCMonth();
      if (m < 0 || (m === 0 && hoy.getUTCDate() < fn.getUTCDate())) edad--;
      if (edad < 12 || edad > 100) {
        ctx.addIssue({ code: "custom", message: "La edad del socio debe estar entre 12 y 100 años", path: ["fechaNacimiento"] });
      }
    }
    if (v.razonSocial && !v.ruc) {
      ctx.addIssue({ code: "custom", message: "Ingresa el RUC correspondiente a la razón social", path: ["ruc"] });
    }
  });

export type SocioInput = z.input<typeof socioSchema>;

async function validarUnicos(data: { dni: string; ruc: string | null }, excludeId?: number) {
  const notSelf = excludeId ? { id: { not: excludeId } } : {};
  const dup = await prisma.socio.findFirst({ where: { dni: data.dni, ...notSelf }, select: { nombreCompleto: true } });
  if (dup) fail(`El DNI ${data.dni} ya está registrado a nombre de ${dup.nombreCompleto}.`);
  if (data.ruc) {
    const dupRuc = await prisma.socio.findFirst({ where: { ruc: data.ruc, ...notSelf }, select: { nombreCompleto: true } });
    if (dupRuc) fail(`El RUC ${data.ruc} ya está registrado a nombre de ${dupRuc.nombreCompleto}.`);
  }
}

function toData(d: z.output<typeof socioSchema>) {
  return {
    nombreCompleto: d.nombreCompleto.toUpperCase(),
    dni: d.dni,
    ruc: d.ruc,
    razonSocial: d.ruc ? d.razonSocial : null,
    telefono: d.telefono,
    email: d.email?.toLowerCase() ?? null,
    fechaNacimiento: parseISODate(d.fechaNacimiento),
  };
}

export async function crearSocio(input: SocioInput) {
  return run(async () => {
    const user = await requireUser("socios:crear");
    const d = socioSchema.parse(input);
    await validarUnicos(d);
    await verificarLimite("socios");
    const socio = await prisma.socio.create({
      data: { empresaId: await empresaActual(),
        ...toData(d),
        estado: "ACTIVO",
        creadoPor: user.username,
        fechaCreacion: nowLocal(),
      },
      select: { id: true, nombreCompleto: true },
    });
    revalidatePath("/socios");
    return socio;
  });
}

export async function actualizarSocio(id: number, input: SocioInput) {
  return run(async () => {
    const user = await requireUser("socios:editar");
    const d = socioSchema.parse(input);
    const actual = await prisma.socio.findUnique({ where: { id }, select: { id: true } });
    if (!actual) fail("Socio no encontrado.");
    await validarUnicos(d, id);
    const socio = await prisma.socio.update({
      where: { id },
      data: { ...toData(d), modificadoPor: user.username, fechaModificacion: nowLocal() },
      select: { id: true, nombreCompleto: true },
    });
    revalidatePath("/socios");
    revalidatePath(`/socios/${id}`);
    return socio;
  });
}

const estadoSocioSchema = z.object({
  id: z.coerce.number().int().positive(),
  estado: z.enum(["ACTIVO", "INACTIVO"]),
  motivo: z.string().trim().optional().nullable(),
  detalle: z.string().trim().max(500, "El detalle es demasiado largo").optional().nullable(),
});

export type SetEstadoSocioInput = z.input<typeof estadoSocioSchema>;

export async function setEstadoSocio(
  inputOrId: number | SetEstadoSocioInput,
  estadoLegacy?: "ACTIVO" | "INACTIVO",
  motivoLegacy?: string | null,
  detalleLegacy?: string | null,
) {
  return run(async () => {
    const input =
      typeof inputOrId === "number"
        ? { id: inputOrId, estado: estadoLegacy!, motivo: motivoLegacy, detalle: detalleLegacy }
        : inputOrId;

    const d = estadoSocioSchema.parse(input);
    const user = await requireUser(d.estado === "INACTIVO" ? "socios:eliminar" : "socios:editar");
    const socio = await prisma.socio.findUnique({
      where: { id: d.id },
      select: { id: true, estado: true, empresaId: true },
    });
    if (!socio) fail("Socio no encontrado.");

    if (d.estado === "INACTIVO") {
      if (!d.motivo?.trim()) {
        fail("Debes indicar obligatoriamente el motivo de la desactivación.");
      }
      if (d.motivo === "OTRO" && (!d.detalle || d.detalle.trim().length < 3)) {
        fail("Debes especificar el detalle cuando seleccionas 'Otro motivo'.");
      }
    }

    if (d.estado === "ACTIVO" && socio.estado !== "ACTIVO") {
      await verificarLimite("socios");
    }

    await prisma.socio.update({
      where: { id: d.id },
      data: { estado: d.estado, modificadoPor: user.username, fechaModificacion: nowLocal() },
    });

    await registrarHistorialEstadoSocio({
      empresaId: socio.empresaId,
      socioId: socio.id,
      estado: d.estado,
      motivo: d.estado === "INACTIVO" ? d.motivo! : (d.motivo || "REACTIVACION"),
      detalle: d.detalle?.trim() || null,
      modificadoPor: user.username,
    });

    revalidatePath("/socios");
    revalidatePath(`/socios/${d.id}`);
  });
}

const descriptorsSchema = z
  .array(z.array(z.number().finite()).min(64, "Muestra facial inválida").max(2048))
  .max(MAX_MUESTRAS_ROSTRO, `Máximo ${MAX_MUESTRAS_ROSTRO} muestras de rostro`);

/**
 * Guarda las muestras faciales (embeddings de Human.js) como JSON array de arrays.
 * Un array vacío o null elimina el registro facial.
 */
export async function guardarRostro(socioId: number, descriptorsJson: string | null) {
  return run(async () => {
    const user = await requireUser("socios:editar");
    let value: string | null = null;
    if (descriptorsJson && descriptorsJson.trim()) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(descriptorsJson);
      } catch {
        fail("Formato de muestras faciales inválido.");
      }
      const arr = descriptorsSchema.parse(parsed);
      value = arr.length ? JSON.stringify(arr) : null;
    }
    const socio = await prisma.socio.findUnique({ where: { id: socioId }, select: { id: true } });
    if (!socio) fail("Socio no encontrado.");
    await prisma.socio.update({
      where: { id: socioId },
      data: { faceDescriptor: value, modificadoPor: user.username, fechaModificacion: nowLocal() },
    });
    revalidatePath(`/socios/${socioId}`);
    revalidatePath("/socios");
  });
}
