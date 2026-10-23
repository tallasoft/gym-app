import "server-only";
import { prisma, type Tx } from "@/lib/prisma";
import { fail } from "@/lib/action";
import { nowLocal } from "@/lib/dates";
import { round2 } from "@/lib/utils";
import { num } from "@/lib/serialize";
import { validarComprobante } from "@/lib/sunat";
import { enviarComprobanteSunat } from "@/lib/integrations/facturacion";
import type { MetodoPagoT, TipoComprobanteT } from "@/lib/constants";
import { esProductoMembresia, requireSesionActiva, validarPinAdmin } from "@/server/caja";
import { moverStock } from "@/server/inventario";
import { empresaActual } from "@/lib/tenant";
import { credencialesFacturacion } from "@/server/empresa";
import { requerirModulo } from "@/server/requerir-modulo";

export type NuevaVenta = {
  socioId?: number | null;
  pagos: { metodoPago: MetodoPagoT; monto: number }[];
  detalles: { productoId: number; cantidad: number; precioUnitario?: number | null }[];
  tipoComprobante: TipoComprobanteT;
  clienteNombre?: string | null;
  clienteDocumento?: string | null;
  /** false cuando el stock ya fue reservado (solicitudes del catálogo). */
  descontarStock?: boolean;
  username: string;
};

/**
 * Registra una venta dentro de una transacción existente. Requiere caja abierta.
 * La emisión electrónica (boleta/factura) se hace después del commit con `procesarComprobante`.
 */
export async function registrarVenta(tx: Tx, v: NuevaVenta) {
  const sesion = await requireSesionActiva(tx);
  if (!v.detalles.length) fail("La venta debe tener al menos un producto.");
  if (!v.pagos.length) fail("Debe registrar al menos un método de pago.");

  const metodos = new Set(v.pagos.map((p) => p.metodoPago));
  if (metodos.size !== v.pagos.length) fail("No repita el mismo método de pago.");
  if (v.pagos.some((p) => !(p.monto > 0))) fail("Cada pago debe ser mayor a cero.");
  // Boletas y facturas solo con el módulo de facturación; si no, nota de venta
  if (v.tipoComprobante !== "NOTA_VENTA") await requerirModulo("FACTURACION");

  const productos = await tx.producto.findMany({
    where: { id: { in: v.detalles.map((d) => d.productoId) } },
  });

  const lineas = v.detalles.map((d) => {
    const p = productos.find((x) => x.id === d.productoId);
    if (!p) fail(`Producto #${d.productoId} no encontrado.`);
    if (!(d.cantidad > 0) || !Number.isInteger(d.cantidad)) fail("La cantidad de cada producto debe ser mayor a cero.");
    const membresia = esProductoMembresia(p.nombre);
    if (!membresia && !p.activo) fail(`El producto ${p.nombre} está inactivo.`);
    const precio = d.precioUnitario ?? num(p.precio);
    return {
      producto: p,
      membresia,
      cantidad: d.cantidad,
      precioUnitario: round2(precio),
      subtotal: round2(precio * d.cantidad),
    };
  });

  const total = round2(lineas.reduce((a, l) => a + l.subtotal, 0));
  const totalPagado = round2(v.pagos.reduce((a, p) => a + p.monto, 0));
  if (totalPagado !== total) {
    fail(`La suma de los pagos (S/ ${totalPagado.toFixed(2)}) no coincide con el total (S/ ${total.toFixed(2)}).`);
  }

  const errorSunat = validarComprobante(v.tipoComprobante, v.clienteDocumento, v.clienteNombre, total);
  if (errorSunat) fail(errorSunat);

  const totalEfectivo = round2(v.pagos.filter((p) => p.metodoPago === "EFECTIVO").reduce((a, p) => a + p.monto, 0));

  const venta = await tx.venta.create({
    data: {
      empresaId: await empresaActual(),
      sesionId: sesion.id,
      socioId: v.socioId ?? null,
      fecha: nowLocal(),
      total,
      totalEfectivo,
      metodoPago: v.pagos[0].metodoPago,
      tipoComprobante: v.tipoComprobante,
      clienteNombre: v.clienteNombre?.trim() || null,
      clienteDocumento: v.clienteDocumento?.trim() || null,
      creadoPor: v.username,
      fechaCreacion: nowLocal(),
      detalles: {
        create: lineas.map((l) => ({
          productoId: l.producto.id,
          cantidad: l.cantidad,
          precioUnitario: l.precioUnitario,
          subtotal: l.subtotal,
        })),
      },
      pagosVenta: { create: v.pagos.map((p) => ({ metodoPago: p.metodoPago, monto: round2(p.monto) })) },
    },
  });

  if (v.descontarStock !== false) {
    for (const l of lineas) {
      if (l.membresia) continue;
      await moverStock(tx, {
        productoId: l.producto.id,
        tipo: "SALIDA",
        cantidad: l.cantidad,
        motivo: "Venta",
        referencia: `Venta #${venta.id}`,
      });
    }
  }

  return venta;
}

/**
 * Asigna serie/correlativo y envía la boleta/factura a SUNAT. Se llama fuera de la
 * transacción de la venta para no retenerla durante la llamada HTTP.
 */
export async function procesarComprobante(ventaId: number) {
  const venta = await prisma.venta.findUniqueOrThrow({
    where: { id: ventaId },
    include: { socio: true, detalles: { include: { producto: true } } },
  });
  if (venta.tipoComprobante === "NOTA_VENTA") return venta;
  await requerirModulo("FACTURACION");

  const esFactura = venta.tipoComprobante === "FACTURA";
  const serie = esFactura ? "F001" : "B001";

  // Reserva de numeración (serializada por la transacción)
  const numerada = await prisma.$transaction(async (tx) => {
    const ultimo = await tx.venta.aggregate({ where: { serie }, _max: { correlativo: true } });
    return tx.venta.update({
      where: { id: ventaId },
      data: { serie, correlativo: (ultimo._max.correlativo ?? 0) + 1 },
    });
  });

  let documento = venta.clienteDocumento ?? "";
  let nombre = venta.clienteNombre ?? "";
  if (!documento && venta.socio) documento = (esFactura ? venta.socio.ruc : venta.socio.dni) ?? "";
  if (!nombre && venta.socio) nombre = (esFactura ? venta.socio.razonSocial : venta.socio.nombreCompleto) ?? "";

  const r = await enviarComprobanteSunat(
    {
      fecha: venta.fecha,
      tipoComprobante: venta.tipoComprobante,
      serie,
      correlativo: numerada.correlativo!,
      documento,
      nombre,
      detalles: venta.detalles.map((d) => ({
        cantidad: d.cantidad,
        precioUnitario: num(d.precioUnitario),
        subtotal: num(d.subtotal),
        productoId: d.productoId,
        productoNombre: d.producto.nombre,
      })),
    },
    await credencialesFacturacion(),
  );

  return prisma.venta.update({ where: { id: ventaId }, data: r });
}

/** Convierte una NOTA_VENTA en BOLETA o FACTURA. */
export async function emitirDesdeNota(input: {
  ventaId: number;
  tipo: "BOLETA" | "FACTURA";
  documento?: string | null;
  nombre?: string | null;
}) {
  const venta = await prisma.venta.findUnique({ where: { id: input.ventaId } });
  if (!venta) fail("Venta no encontrada.");
  if (!venta.activo) fail("No se puede emitir comprobante sobre una venta anulada.");
  if (venta.tipoComprobante !== "NOTA_VENTA") fail(`Esta venta ya es un comprobante fiscal (${venta.tipoComprobante}).`);
  await requerirModulo("FACTURACION");

  const documento = input.documento?.trim() || venta.clienteDocumento;
  const nombre = input.nombre?.trim() || venta.clienteNombre;
  const err = validarComprobante(input.tipo, documento, nombre, num(venta.total));
  if (err) fail(err);

  await prisma.venta.update({
    where: { id: venta.id },
    data: { tipoComprobante: input.tipo, clienteDocumento: documento, clienteNombre: nombre },
  });
  return procesarComprobante(venta.id);
}

/**
 * Anula una venta: requiere PIN de administrador y caja abierta. Repone stock,
 * desactiva la suscripción asociada (si era cobro de plan) y deja log inmutable.
 */
export async function anularVenta(input: { ventaId: number; motivo: string; pinAdmin: string; username: string }) {
  if (!input.motivo.trim()) fail("Indique el motivo de la anulación.");

  return prisma.$transaction(async (tx) => {
    const admin = await validarPinAdmin(input.pinAdmin, tx);
    const sesion = await requireSesionActiva(tx);
    const venta = await tx.venta.findUnique({
      where: { id: input.ventaId },
      include: { detalles: { include: { producto: true } }, pago: true },
    });
    if (!venta) fail("Venta no encontrada.");
    if (!venta.activo) fail("El comprobante ya fue anulado anteriormente.");

    for (const d of venta.detalles) {
      if (esProductoMembresia(d.producto.nombre)) continue;
      await moverStock(tx, {
        productoId: d.productoId,
        tipo: "ENTRADA",
        cantidad: d.cantidad,
        motivo: "Anulación de venta",
        referencia: `Venta #${venta.id}`,
      });
    }

    const updated = await tx.venta.update({
      where: { id: venta.id },
      data: {
        activo: false,
        motivoAnulacion: input.motivo.trim(),
        anuladoPor: admin,
        anuladoAt: nowLocal(),
        modificadoPor: input.username,
        fechaModificacion: nowLocal(),
      },
    });

    if (venta.pago) {
      await tx.suscripcion.update({ where: { id: venta.pago.suscripcionId }, data: { activo: false } });
    }

    await tx.logAnulacion.create({
      data: {
        empresaId: await empresaActual(),
        ventaId: venta.id,
        sesionId: sesion.id,
        motivo: input.motivo.trim(),
        anuladoPor: admin,
        montoDevueltoEfectivo: venta.totalEfectivo,
        fecha: nowLocal(),
      },
    });

    return updated;
  });
}
