import "server-only";
import { z } from "zod";
import { prismaBase } from "@/lib/prisma";
import { fail } from "@/lib/action";
import { num } from "@/lib/serialize";
import { CODIGOS_MODULO, MODULOS } from "@/lib/modulos";
import { sincronizarModulos } from "@/server/provision";

const limite = z
  .number()
  .int("El límite debe ser un número entero")
  .positive("El límite debe ser mayor a cero")
  .nullable(); // null = ilimitado

const texto = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

const planSchema = z.object({
  codigo: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_]{2,30}$/, "El código solo puede tener mayúsculas, números y guion bajo (ej. PRO_ANUAL)"),
  nombre: z.string().trim().min(2, "Ingresa el nombre del plan").max(100),
  descripcion: texto(255),
  precioMensual: z.number().min(0, "El precio no puede ser negativo").max(100000),
  precioImplementacion: z.number().min(0, "El precio no puede ser negativo").max(100000).optional(),
  maxSocios: limite.optional(),
  maxUsuarios: limite.optional(),
  consultasMes: limite.optional(),
  soporte: texto(150),
  destacado: z.boolean().optional(),
  orden: z.number().int().min(0).max(1000).optional(),
  activo: z.boolean().optional(),
  /** Códigos de módulos incluidos (FACTURACION, CONSULTAS, CATALOGO, CORREOS) */
  modulos: z.array(z.enum(CODIGOS_MODULO, { message: "Módulo no válido" })).max(MODULOS.length).optional(),
  /** Lo que incluye el plan, en orden (se muestra en el panel y en cotizaciones) */
  caracteristicas: z.array(z.string().trim().min(1).max(255)).max(30).optional(),
});

type DatosPlan = z.infer<typeof planSchema>;

const INCLUDE = {
  modulos: { select: { moduloCodigo: true } },
  caracteristicas: { orderBy: { orden: "asc" as const }, select: { texto: true } },
  _count: { select: { empresas: true } },
};

type PlanConRelaciones = Awaited<ReturnType<typeof leerPlan>>;

function leerPlan(id: number) {
  return prismaBase.planPlataforma.findUniqueOrThrow({ where: { id }, include: INCLUDE });
}

/** Forma pública de un plan (decimales a número, relaciones aplanadas). */
export function planDto(p: NonNullable<PlanConRelaciones>) {
  const { _count, modulos, caracteristicas, precioMensual, precioImplementacion, ...resto } = p;
  return {
    ...resto,
    precioMensual: num(precioMensual),
    precioImplementacion: num(precioImplementacion),
    modulos: CODIGOS_MODULO.filter((c) => modulos.some((m) => m.moduloCodigo === c)),
    caracteristicas: caracteristicas.map((c) => c.texto),
    empresas: _count.empresas,
  };
}

/** Catálogo de planes con módulos, características y cuántas empresas lo usan. */
export async function listarPlanes() {
  const planes = await prismaBase.planPlataforma.findMany({
    orderBy: [{ orden: "asc" }, { precioMensual: "asc" }],
    include: INCLUDE,
  });
  return planes.map(planDto);
}

/** Catálogo de módulos opcionales (para asignarlos a planes y empresas). */
export async function listarModulos() {
  await sincronizarModulos(prismaBase);
  return prismaBase.moduloPlataforma.findMany({ orderBy: { orden: "asc" } });
}

/** Campos escalares del plan (sin relaciones). */
function camposPlan(d: Partial<DatosPlan>) {
  const { modulos: _m, caracteristicas: _c, codigo: _codigo, ...campos } = d;
  return campos;
}

export async function crearPlan(input: unknown) {
  const d = planSchema.parse(input);
  if (await prismaBase.planPlataforma.findUnique({ where: { codigo: d.codigo } })) fail(`Ya existe un plan con el código ${d.codigo}.`);
  await sincronizarModulos(prismaBase);
  const p = await prismaBase.planPlataforma.create({
    data: {
      ...camposPlan(d),
      codigo: d.codigo,
      nombre: d.nombre,
      precioMensual: d.precioMensual,
      maxSocios: d.maxSocios ?? null,
      maxUsuarios: d.maxUsuarios ?? null,
      consultasMes: d.consultasMes ?? null,
      activo: d.activo ?? true,
      modulos: { create: (d.modulos ?? []).map((moduloCodigo) => ({ moduloCodigo })) },
      caracteristicas: { create: (d.caracteristicas ?? []).map((texto, orden) => ({ texto, orden })) },
    },
    include: INCLUDE,
  });
  return planDto(p);
}

/**
 * Edita un plan. El código no cambia (es la referencia estable que usan las integraciones).
 * `modulos` y `caracteristicas`, si se envían, reemplazan la lista completa. Quitar un módulo
 * afecta de inmediato a las empresas del plan (salvo las que lo tengan activado aparte).
 * Bajar un límite por debajo del uso actual no elimina datos: solo impide agregar más.
 */
export async function actualizarPlan(id: number, input: unknown) {
  const d = planSchema.omit({ codigo: true }).partial().parse(input);
  const actual = await prismaBase.planPlataforma.findUnique({ where: { id } });
  if (!actual) fail("Plan no encontrado.");
  if (d.modulos) await sincronizarModulos(prismaBase);

  await prismaBase.$transaction(async (tx) => {
    await tx.planPlataforma.update({ where: { id }, data: camposPlan(d) });
    if (d.modulos) {
      await tx.planModulo.deleteMany({ where: { planId: id, moduloCodigo: { notIn: d.modulos } } });
      await tx.planModulo.createMany({ data: d.modulos.map((moduloCodigo) => ({ planId: id, moduloCodigo })), skipDuplicates: true });
    }
    if (d.caracteristicas) {
      await tx.planCaracteristica.deleteMany({ where: { planId: id } });
      await tx.planCaracteristica.createMany({ data: d.caracteristicas.map((texto, orden) => ({ planId: id, texto, orden })) });
    }
  });
  return planDto(await leerPlan(id));
}
