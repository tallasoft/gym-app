"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma, prismaBase } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { fail, run } from "@/lib/action";
import { nowLocal } from "@/lib/dates";
import { empresaActual } from "@/lib/tenant";

const PATH = "/configuracion";

function revalidar() {
  revalidatePath(PATH);
  revalidatePath("/catalogo");
}

/** URL de imagen propia (subida con /api/upload) o absoluta http(s). */
const imagenUrlSchema = z
  .string()
  .trim()
  .min(1, "Sube una imagen")
  .max(255, "La URL de la imagen es demasiado larga")
  .refine((v) => v.startsWith("/api/uploads/") || /^https?:\/\//i.test(v), "URL de imagen inválida");

const optText = (max: number, msg = "Texto demasiado largo") =>
  z
    .string()
    .trim()
    .max(max, msg)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

async function configuracion() {
  return (await prisma.configuracionWeb.findFirst({ orderBy: { id: "asc" } })) ?? prisma.configuracionWeb.create({ data: { empresaId: await empresaActual(),} });
}

// ───────────────────────────── Marca ─────────────────────────────

export async function guardarLogo(logoUrl: string | null) {
  return run(async () => {
    await requireUser("catalogo:editar");
    const url = logoUrl ? imagenUrlSchema.parse(logoUrl) : null;
    const cfg = await configuracion();
    await prisma.configuracionWeb.update({ where: { id: cfg.id }, data: { logoUrl: url } });
    // Mismo logo para la empresa (login, ticket y panel central)
    await prismaBase.empresa.update({ where: { id: cfg.empresaId }, data: { logoUrl: url } });
    revalidar();
    revalidatePath("/", "layout");
  });
}

// ───────────────────────────── Datos de pago ─────────────────────────────

const pagoSchema = z.object({
  yapeNumber: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? v : null))
    .pipe(z.string().regex(/^9\d{8}$/, "El número de Yape debe tener 9 dígitos y empezar con 9").nullable()),
  yapeTitular: optText(255),
  numeroCuenta: optText(255)
    .pipe(z.string().regex(/^\d[\d -]{4,28}\d$/, "Número de cuenta inválido (solo dígitos, espacios y guiones)").nullable()),
  cuentaTitular: optText(255),
  cciNumber: optText(255).pipe(z.string().regex(/^\d{20}$/, "El CCI debe tener 20 dígitos").nullable()),
});

export async function guardarDatosPago(input: z.input<typeof pagoSchema>) {
  return run(async () => {
    await requireUser("catalogo:editar");
    const d = pagoSchema.parse(input);
    if (d.yapeNumber && !d.yapeTitular) fail("Indica el titular de la cuenta Yape.");
    if (d.numeroCuenta && !d.cuentaTitular) fail("Indica el titular de la cuenta bancaria.");
    const cfg = await configuracion();
    await prisma.configuracionWeb.update({
      where: { id: cfg.id },
      data: {
        yapeNumber: d.yapeNumber,
        yapeTitular: d.yapeTitular,
        yapeNombre: d.yapeTitular, // columna heredada: se mantiene sincronizada
        numeroCuenta: d.numeroCuenta,
        cuentaTitular: d.cuentaTitular,
        cciNumber: d.cciNumber,
      },
    });
    revalidar();
  });
}

// ───────────────────────────── Slider ─────────────────────────────

const sliderSchema = z.object({
  imagenUrl: imagenUrlSchema,
  titulo: optText(255),
  descripcion: optText(500),
  enlaceUrl: optText(255).pipe(
    z
      .string()
      .refine((v) => v.startsWith("/") || /^https?:\/\//i.test(v), "El enlace debe iniciar con / o http(s)://")
      .nullable(),
  ),
  textoBoton: optText(255),
});

export async function crearSlider(input: z.input<typeof sliderSchema>) {
  return run(async () => {
    await requireUser("catalogo:editar");
    const d = sliderSchema.parse(input);
    if (d.textoBoton && !d.enlaceUrl) fail("Si indicas un texto de botón, agrega también el enlace.");
    const s = await prisma.sliderWeb.create({ data: { ...d, empresaId: await empresaActual() }, select: { id: true } });
    revalidar();
    return s.id;
  });
}

export async function eliminarSlider(id: number) {
  return run(async () => {
    await requireUser("catalogo:editar");
    await prisma.sliderWeb.delete({ where: { id } });
    revalidar();
  });
}

// ───────────────────────────── Planes en catálogo ─────────────────────────────

export async function setPlanEnCatalogo(id: number, mostrar: boolean) {
  return run(async () => {
    const me = await requireUser("catalogo:editar");
    const m = await prisma.membresia.findUnique({ where: { id }, select: { estado: true } });
    if (!m) fail("Plan no encontrado.");
    if (mostrar && m.estado !== "DISPONIBLE") fail("Solo los planes disponibles pueden mostrarse en el catálogo.");
    await prisma.membresia.update({
      where: { id },
      data: { mostrarEnCatalogo: mostrar, modificadoPor: me.username, fechaModificacion: nowLocal() },
    });
    revalidar();
    revalidatePath("/planes");
  });
}

export async function setImagenPlan(id: number, imagenUrl: string | null) {
  return run(async () => {
    const me = await requireUser("catalogo:editar");
    const url = imagenUrl ? z.string().max(500).pipe(imagenUrlSchema).parse(imagenUrl) : null;
    await prisma.membresia.update({
      where: { id },
      data: { imagenUrl: url, modificadoPor: me.username, fechaModificacion: nowLocal() },
    });
    revalidar();
    revalidatePath("/planes");
  });
}
