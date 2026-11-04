"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser, AuthError } from "@/lib/auth";
import { fail, run } from "@/lib/action";
import { nowLocal, parseISODate, today } from "@/lib/dates";
import { round2 } from "@/lib/utils";
import { PRODUCTO_MEMBRESIA } from "@/lib/constants";
import { moverStock } from "@/server/inventario";
import { empresaActual } from "@/lib/tenant";

const id = z.coerce.number().int().positive();
const txt = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

function revalidar() {
  revalidatePath("/productos");
  revalidatePath("/pos");
}

// ───────────────────────────── Productos ─────────────────────────────

const productoSchema = z.object({
  nombre: z.string().trim().min(2, "Ingresa el nombre del producto").max(150, "El nombre es demasiado largo"),
  categoriaId: id.nullable().optional(),
  precio: z.coerce.number({ message: "Precio inválido" }).positive("El precio debe ser mayor a cero").max(99999999, "Precio inválido"),
  stockMinimo: z.coerce.number().int("El stock mínimo debe ser entero").min(0, "El stock mínimo no puede ser negativo"),
  stockInicial: z.coerce.number().int("El stock debe ser entero").min(0, "El stock no puede ser negativo").optional(),
  fechaVencimiento: txt.pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de vencimiento inválida").nullable()),
  descripcion: txt.pipe(z.string().max(500, "La descripción es demasiado larga").nullable()),
  imagenUrl: txt.pipe(z.string().max(255, "La URL de la imagen es demasiado larga").nullable()),
});

export type ProductoInput = z.input<typeof productoSchema>;

async function validarProducto(d: z.output<typeof productoSchema>, excludeId?: number) {
  if (d.nombre.toLowerCase().startsWith(PRODUCTO_MEMBRESIA.toLowerCase())) {
    fail("Ese nombre está reservado para uso interno del sistema.");
  }
  const dup = await prisma.producto.findFirst({
    where: { nombre: d.nombre, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
  if (dup) fail(`Ya existe un producto con el nombre "${d.nombre}".`);
  if (d.categoriaId) {
    const cat = await prisma.categoriaProducto.findUnique({ where: { id: d.categoriaId } });
    if (!cat) fail("La categoría seleccionada no existe.");
    if (!cat.activo) fail("La categoría seleccionada no está activa.");
  }
  if (d.fechaVencimiento) {
    const fv = parseISODate(d.fechaVencimiento);
    if (!fv) fail("Fecha de vencimiento inválida.");
    if (fv < today()) fail("La fecha de vencimiento no puede ser anterior a la fecha de hoy.");
  }
}

function toData(d: z.output<typeof productoSchema>) {
  return {
    nombre: d.nombre,
    categoriaId: d.categoriaId ?? null,
    precio: round2(d.precio),
    stockMinimo: d.stockMinimo,
    fechaVencimiento: parseISODate(d.fechaVencimiento),
    descripcion: d.descripcion,
    imagenUrl: d.imagenUrl,
  };
}

export async function crearProducto(input: ProductoInput) {
  return run(async () => {
    const user = await requireUser("productos:crear");
    const d = productoSchema.parse(input);
    await validarProducto(d);
    const producto = await prisma.$transaction(async (tx) => {
      const p = await tx.producto.create({
        data: { empresaId: await empresaActual(), ...toData(d), stock: 0, activo: true, creadoPor: user.username, fechaCreacion: nowLocal() },
        select: { id: true, nombre: true },
      });
      if (d.stockInicial && d.stockInicial > 0) {
        await moverStock(tx, {
          productoId: p.id,
          tipo: "ENTRADA",
          cantidad: d.stockInicial,
          motivo: "Stock inicial",
          referencia: `Alta de producto por ${user.username}`,
        });
      }
      return p;
    });
    revalidar();
    return producto;
  });
}

export async function actualizarProducto(productoId: number, input: ProductoInput) {
  return run(async () => {
    const user = await requireUser("productos:editar");
    const pid = id.parse(productoId);
    const d = productoSchema.parse(input);
    const actual = await prisma.producto.findUnique({ where: { id: pid }, select: { nombre: true } });
    if (!actual) fail("Producto no encontrado.");
    if (actual.nombre.startsWith(PRODUCTO_MEMBRESIA)) fail("Este producto es interno y no se puede editar.");
    await validarProducto(d, pid);
    await prisma.producto.update({
      where: { id: pid },
      data: { ...toData(d), modificadoPor: user.username, fechaModificacion: nowLocal() },
    });
    revalidar();
  });
}

export async function setProductoActivo(productoId: number, activo: boolean) {
  return run(async () => {
    const user = await requireUser("productos:eliminar");
    const pid = id.parse(productoId);
    const p = await prisma.producto.findUnique({ where: { id: pid }, select: { nombre: true } });
    if (!p) fail("Producto no encontrado.");
    if (p.nombre.startsWith(PRODUCTO_MEMBRESIA)) fail("Este producto es interno y no se puede modificar.");
    await prisma.producto.update({
      where: { id: pid },
      data: { activo: !!activo, modificadoPor: user.username, fechaModificacion: nowLocal() },
    });
    revalidar();
  });
}

// ───────────────────────────── Inventario ─────────────────────────────

const ajusteSchema = z.object({
  productoId: id,
  tipo: z.enum(["ENTRADA", "SALIDA", "AJUSTE"], { message: "Tipo de movimiento inválido" }),
  cantidad: z.coerce.number().int("La cantidad debe ser un número entero").min(0, "La cantidad no puede ser negativa"),
  motivo: z.string().trim().min(3, "Indica el motivo del movimiento").max(500),
  referencia: txt.pipe(z.string().max(255).nullable()),
});

export type AjusteInput = z.input<typeof ajusteSchema>;

export async function ajustarStock(input: AjusteInput) {
  return run(async () => {
    const user = await requireUser();
    if (!user.permisos.includes("inventario:editar") && !user.permisos.includes("productos:editar")) {
      throw new AuthError("No tienes permiso para ajustar el inventario.");
    }
    const d = ajusteSchema.parse(input);
    const p = await prisma.producto.findUnique({ where: { id: d.productoId }, select: { nombre: true } });
    if (!p) fail("Producto no encontrado.");
    if (p.nombre.startsWith(PRODUCTO_MEMBRESIA)) fail("Este producto es interno y no maneja stock.");
    const mov = await prisma.$transaction((tx) =>
      moverStock(tx, {
        productoId: d.productoId,
        tipo: d.tipo,
        cantidad: d.cantidad,
        motivo: d.motivo,
        referencia: d.referencia ?? `Ajuste manual por ${user.username}`,
      }),
    );
    await prisma.producto.update({
      where: { id: d.productoId },
      data: { modificadoPor: user.username, fechaModificacion: nowLocal() },
    });
    revalidar();
    return { stockNuevo: mov.stockNuevo };
  });
}

// ───────────────────────────── Categorías ─────────────────────────────

const categoriaNombre = z
  .string()
  .trim()
  .min(2, "El nombre de la categoría es obligatorio")
  .max(100, "El nombre es demasiado largo")
  .regex(/^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]+$/, "El nombre de la categoría solo puede contener letras y espacios.")
  .transform((v) => v.replace(/\s+/g, " ").toUpperCase());

async function validarCategoriaUnica(nombre: string, excludeId?: number) {
  const dup = await prisma.categoriaProducto.findFirst({
    where: { nombre, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
  if (dup) fail(`Ya existe una categoría con el nombre: ${nombre}`);
}

export async function crearCategoria(nombre: string) {
  return run(async () => {
    await requireUser("productos:crear");
    const n = categoriaNombre.parse(nombre);
    await validarCategoriaUnica(n);
    const c = await prisma.categoriaProducto.create({ data: { empresaId: await empresaActual(), nombre: n, activo: true } });
    revalidar();
    return c;
  });
}

export async function actualizarCategoria(categoriaId: number, nombre: string) {
  return run(async () => {
    await requireUser("productos:editar");
    const cid = id.parse(categoriaId);
    const n = categoriaNombre.parse(nombre);
    await validarCategoriaUnica(n, cid);
    await prisma.categoriaProducto.update({ where: { id: cid }, data: { nombre: n } });
    revalidar();
  });
}

export async function setCategoriaActiva(categoriaId: number, activo: boolean) {
  return run(async () => {
    await requireUser(activo ? "productos:editar" : "productos:eliminar");
    const cid = id.parse(categoriaId);
    await prisma.categoriaProducto.update({ where: { id: cid }, data: { activo: !!activo } });
    revalidar();
  });
}
