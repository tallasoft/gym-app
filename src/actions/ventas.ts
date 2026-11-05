"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { fail, run } from "@/lib/action";
import { METODOS_PAGO, TIPOS_COMPROBANTE } from "@/lib/constants";
import { anularVenta, emitirDesdeNota, procesarComprobante, registrarVenta } from "@/server/ventas";
import { esProductoMembresia } from "@/server/caja";
import { ventaTicket } from "@/server/tickets";
import type { TicketData } from "@/components/app/ticket";

const id = z.coerce.number().int().positive();
const txt = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

function revalidarVentas() {
  revalidatePath("/pos");
  revalidatePath("/ventas");
  revalidatePath("/productos");
  revalidatePath("/caja");
  revalidatePath("/", "layout");
}

// ───────────────────────────── Punto de venta ─────────────────────────────

const posSchema = z.object({
  socioId: id.nullable().optional(),
  items: z
    .array(
      z.object({
        productoId: id,
        cantidad: z.coerce.number().int("La cantidad debe ser un número entero").positive("La cantidad debe ser mayor a cero"),
      }),
    )
    .min(1, "Agrega al menos un producto al carrito."),
  pagos: z
    .array(
      z.object({
        metodoPago: z.enum(METODOS_PAGO, { message: "Método de pago inválido" }),
        monto: z.coerce.number().positive("Cada pago debe ser mayor a cero"),
        numeroOperacion: z.string().trim().optional().nullable(),
      }),
    )
    .min(1, "Registra al menos un método de pago.")
    .max(4, "Máximo 4 métodos de pago."),
  tipoComprobante: z.enum(TIPOS_COMPROBANTE, { message: "Selecciona el tipo de comprobante" }),
  clienteNombre: txt,
  clienteDocumento: txt,
});

export type VentaPOSInput = z.input<typeof posSchema>;

export async function registrarVentaPOS(input: VentaPOSInput) {
  return run(async (): Promise<TicketData> => {
    const user = await requireUser("ventas:crear");
    const d = posSchema.parse(input);

    // Agrupa líneas repetidas del mismo producto
    const cantidades = new Map<number, number>();
    for (const it of d.items) cantidades.set(it.productoId, (cantidades.get(it.productoId) ?? 0) + it.cantidad);

    const productos = await prisma.producto.findMany({
      where: { id: { in: [...cantidades.keys()] } },
      select: { id: true, nombre: true },
    });
    if (productos.some((p) => esProductoMembresia(p.nombre))) {
      fail("Los planes se cobran desde el módulo de Socios / Suscripciones.");
    }

    const venta = await prisma.$transaction(
      (tx) =>
        registrarVenta(tx, {
          socioId: d.socioId ?? null,
          detalles: [...cantidades.entries()].map(([productoId, cantidad]) => ({ productoId, cantidad })),
          pagos: d.pagos,
          tipoComprobante: d.tipoComprobante,
          clienteNombre: d.clienteNombre,
          clienteDocumento: d.clienteDocumento,
          username: user.username,
        }),
      { timeout: 20000 },
    );

    if (venta.tipoComprobante !== "NOTA_VENTA") {
      try {
        await procesarComprobante(venta.id);
      } catch (e) {
        // La venta ya quedó registrada; el comprobante se puede reintentar desde Ventas.
        console.error("Error al emitir comprobante", e);
      }
    }

    revalidarVentas();
    return ventaTicket(venta.id);
  });
}

// ───────────────────────────── Anulación / comprobantes ─────────────────────────────

const anularSchema = z.object({
  ventaId: id,
  motivo: z.string().trim().min(3, "Indica el motivo de la anulación o extorno."),
  pin: z.string().trim().min(4, "Ingresa el PIN de administrador"),
  metodoSunat: z.enum(["NOTA_CREDITO", "COMUNICACION_BAJA"]).optional(),
});

export async function anular(input: z.input<typeof anularSchema>) {
  return run(async () => {
    const user = await requireUser("ventas:anular");
    const d = anularSchema.parse(input);
    await anularVenta({
      ventaId: d.ventaId,
      motivo: d.motivo,
      pinAdmin: d.pin,
      username: user.username,
      metodoSunat: d.metodoSunat,
    });
    revalidarVentas();
    revalidatePath("/suscripciones");
    revalidatePath("/socios");
  });
}

const emitirSchema = z.object({
  ventaId: id,
  tipo: z.enum(["BOLETA", "FACTURA"], { message: "Selecciona Boleta o Factura" }),
  documento: txt,
  nombre: txt,
});

export async function emitirComprobante(input: z.input<typeof emitirSchema>) {
  return run(async (): Promise<TicketData> => {
    await requireUser("ventas:crear");
    const d = emitirSchema.parse(input);
    await emitirDesdeNota({ ventaId: d.ventaId, tipo: d.tipo, documento: d.documento, nombre: d.nombre });
    revalidatePath("/ventas");
    return ventaTicket(d.ventaId);
  });
}

export async function obtenerTicket(ventaId: number) {
  return run(async (): Promise<TicketData> => {
    await requireUser("ventas:ver");
    const vid = id.parse(ventaId);
    const existe = await prisma.venta.findUnique({ where: { id: vid }, select: { id: true } });
    if (!existe) fail("Venta no encontrada.");
    return ventaTicket(vid);
  });
}
