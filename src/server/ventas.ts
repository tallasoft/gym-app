import "server-only";
import { prisma, type Tx } from "@/lib/prisma";
import { fail } from "@/lib/action";
import { nowLocal } from "@/lib/dates";
import { formatMoney, round2 } from "@/lib/utils";
import { num } from "@/lib/serialize";
import { validarComprobante } from "@/lib/sunat";
import { anularComprobanteSunat, enviarComprobanteSunat } from "@/lib/integrations/facturacion";
import type { MetodoPagoT, TipoComprobanteT } from "@/lib/constants";
import { construirResumen, esProductoMembresia, requireSesionActiva, validarPinAdmin } from "@/server/caja";
import { moverStock } from "@/server/inventario";
import { empresaActual } from "@/lib/tenant";
import { credencialesFacturacion } from "@/server/empresa";
import { requerirModulo } from "@/server/requerir-modulo";
import { validarOperacionUnica } from "@/server/antifraude";

export type NuevaVenta = {
  socioId?: number | null;
  pagos: { metodoPago: MetodoPagoT; monto: number; numeroOperacion?: string | null }[];
  detalles: { productoId: number; cantidad: number; precioUnitario?: number | null }[];
  tipoComprobante: TipoComprobanteT;
  clienteNombre?: string | null;
  clienteDocumento?: string | null;
  /** false cuando el stock ya fue reservado (solicitudes del catálogo). */
  descontarStock?: boolean;
  username: string;
  numeroOperacion?: string | null;
  excluirSolicitudProductoId?: number;
  excluirSolicitudMembresiaId?: number;
  excluirVentaId?: number;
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
    if (precio < 0 || !Number.isFinite(precio)) {
      fail(`El precio del producto ${p.nombre} no puede ser negativo.`);
    }
    return {
      producto: p,
      membresia,
      cantidad: d.cantidad,
      precioUnitario: round2(precio),
      subtotal: round2(precio * d.cantidad),
    };
  });

  const total = round2(lineas.reduce((a, l) => a + l.subtotal, 0));
  if (total < 0) {
    fail("El total de la venta no puede ser negativo.");
  }
  const totalPagado = round2(v.pagos.reduce((a, p) => a + p.monto, 0));
  if (totalPagado !== total) {
    fail(`La suma de los pagos (S/ ${totalPagado.toFixed(2)}) no coincide con el total (S/ ${total.toFixed(2)}).`);
  }

  const errorSunat = validarComprobante(v.tipoComprobante, v.clienteDocumento, v.clienteNombre, total);
  if (errorSunat) fail(errorSunat);

  const empresaId = await empresaActual();

  // Validación antifraude de comprobantes / vouchers bancarios
  const pagosValidados = await Promise.all(
    v.pagos.map(async (p) => {
      const op = p.numeroOperacion || v.numeroOperacion;
      const opNormalizado = await validarOperacionUnica(tx, {
        numeroOperacion: op,
        metodoPago: p.metodoPago,
        empresaId,
        excluirVentaId: v.excluirVentaId,
        excluirSolicitudProductoId: v.excluirSolicitudProductoId,
        excluirSolicitudMembresiaId: v.excluirSolicitudMembresiaId,
      });
      return {
        ...p,
        numeroOperacion: opNormalizado || null,
      };
    }),
  );

  const totalEfectivo = round2(pagosValidados.filter((p) => p.metodoPago === "EFECTIVO").reduce((a, p) => a + p.monto, 0));
  const principalOp = pagosValidados.find((p) => p.numeroOperacion)?.numeroOperacion ?? null;

  const venta = await tx.venta.create({
    data: {
      empresaId,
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
      pagosVenta: {
        create: pagosValidados.map((p) => ({
          metodoPago: p.metodoPago,
          monto: round2(p.monto),
        })),
      },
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
 * Anula o extorna una venta:
 * - Si es de la misma sesión activa: no exige PIN admin de forma obligatoria,
 *   cancela la venta y descuenta automáticamente el ingreso de la caja actual.
 * - Si es de una sesión anterior (caja ya cerrada): EXIGE obligatoriamente el PIN
 *   de Administrador y genera un movimiento de EGRESO en la caja actual por el efectivo devuelto,
 *   evitando descuadres de dinero en el cajón de hoy.
 * - Repone stock en inventario y desactiva suscripción asociada si aplica.
 */
export async function anularVenta(input: {
  ventaId: number;
  motivo: string;
  pinAdmin?: string | null;
  username: string;
  metodoSunat?: "NOTA_CREDITO" | "COMUNICACION_BAJA";
}) {
  if (!input.motivo?.trim()) fail("Indique el motivo obligatorio de la anulación o extorno.");
  if (!input.pinAdmin?.trim()) {
    fail("Se requiere obligatoriamente el PIN de Administrador para anular o extornar cualquier venta.");
  }

  // 1. Obtener la venta para verificar tipo de comprobante y estado fiscal
  const venta = await prisma.venta.findUnique({
    where: { id: input.ventaId },
    include: {
      detalles: { include: { producto: true } },
      pago: true,
      pagosVenta: true,
      socio: true,
    },
  });
  if (!venta) fail("Venta no encontrada.");
  if (!venta.activo) fail("El comprobante ya fue anulado anteriormente.");

  const sesion = await requireSesionActiva(prisma);
  const autorizadoPor = await validarPinAdmin(input.pinAdmin, prisma);

  const esFiscalDeclarado =
    (venta.tipoComprobante === "BOLETA" || venta.tipoComprobante === "FACTURA") &&
    !!venta.serie &&
    !!venta.correlativo &&
    venta.estadoSunat !== "ERROR_API";

  let datosSunatAnulacion: {
    estadoSunat: string;
    codigoHash: string | null;
    enlacePdfTicket: string | null;
    enlacePdfA4: string | null;
    enlaceXmlSinFirmar: string | null;
    enlaceXmlFirmado: string | null;
    enlaceCdr: string | null;
  } | null = null;

  // 2. Si es BOLETA o FACTURA declarada ante SUNAT:
  // Se prohíbe anulación simple en base de datos. Se invoca obligatoriamente al facturador electrónico.
  if (esFiscalDeclarado) {
    const cred = await credencialesFacturacion();
    const docCliente = venta.clienteDocumento || (venta.socio ? (venta.tipoComprobante === "FACTURA" ? venta.socio.ruc : venta.socio.dni) : "") || "";
    const nomCliente = venta.clienteNombre || (venta.socio ? (venta.tipoComprobante === "FACTURA" ? venta.socio.razonSocial : venta.socio.nombreCompleto) : "") || "";

    const resSunat = await anularComprobanteSunat(
      {
        fecha: venta.fecha,
        tipoComprobante: venta.tipoComprobante as "BOLETA" | "FACTURA",
        serie: venta.serie!,
        correlativo: venta.correlativo!,
        documento: docCliente,
        nombre: nomCliente,
        motivo: input.motivo.trim(),
        total: num(venta.total),
        detalles: venta.detalles.map((d) => ({
          cantidad: d.cantidad,
          precioUnitario: num(d.precioUnitario),
          subtotal: num(d.subtotal),
          productoId: d.productoId,
          productoNombre: d.producto.nombre,
        })),
      },
      cred,
      input.metodoSunat ?? "NOTA_CREDITO",
    );

    // Solo si la respuesta del facturador es exitosa (o queda en cola asegurada), se permite continuar.
    if (!resSunat.exito) {
      fail(
        `No se pudo anular el comprobante ante SUNAT (${resSunat.mensaje || resSunat.estadoSunat}). La venta permanece activa y no se realizó el extorno en caja ni la reposición de stock.`,
      );
    }

    datosSunatAnulacion = {
      estadoSunat: resSunat.estadoSunat,
      codigoHash: resSunat.codigoHash || venta.codigoHash,
      enlacePdfTicket: resSunat.enlacePdfTicket || venta.enlacePdfTicket,
      enlacePdfA4: resSunat.enlacePdfA4 || venta.enlacePdfA4,
      enlaceXmlSinFirmar: resSunat.enlaceXmlSinFirmar || venta.enlaceXmlSinFirmar,
      enlaceXmlFirmado: resSunat.enlaceXmlFirmado || venta.enlaceXmlFirmado,
      enlaceCdr: resSunat.enlaceCdr || null,
    };
  }

  // 3. Ejecución atómica del extorno: caja, reposición de inventario y estado inmutable
  return prisma.$transaction(async (tx) => {
    // ¿Pertenece a una sesión de caja anterior que ya cerró?
    const esDeCajaCerrada = venta.sesionId !== sesion.id;

    // 3.1 Reposición de stock físico
    for (const d of venta.detalles) {
      if (esProductoMembresia(d.producto.nombre)) continue;
      await moverStock(tx, {
        productoId: d.productoId,
        tipo: "ENTRADA",
        cantidad: d.cantidad,
        motivo: `Extorno / Anulación ${venta.tipoComprobante} #${venta.id}${datosSunatAnulacion ? ` (${datosSunatAnulacion.estadoSunat})` : ""}`,
        referencia: `Venta #${venta.id}`,
      });
    }

    // 3.2 Si es de una caja anterior y hubo dinero en efectivo, el cajero de hoy está
    // entregando efectivo de la caja activa. Se genera un egreso para descontar del saldo esperado.
    const efectivoDevuelto = num(venta.totalEfectivo);
    if (esDeCajaCerrada && efectivoDevuelto > 0) {
      const resumenActual = await construirResumen(sesion.id, tx);
      if (efectivoDevuelto > resumenActual.montoEsperadoEfectivo) {
        fail(
          `No hay suficiente efectivo en la caja actual para devolver ${formatMoney(efectivoDevuelto)}. Saldo en caja: ${formatMoney(resumenActual.montoEsperadoEfectivo)}`,
        );
      }

      await tx.movimientoCaja.create({
        data: {
          empresaId: await empresaActual(),
          sesionId: sesion.id,
          tipo: "EGRESO",
          descripcion: `Extorno Venta #${venta.id} (Caja anterior${datosSunatAnulacion ? ` - SUNAT ${datosSunatAnulacion.estadoSunat}` : ""}): ${input.motivo.trim()}`,
          monto: efectivoDevuelto,
          username: input.username,
          autorizadoPor,
          fecha: nowLocal(),
        },
      });
    }

    // 3.3 Marcar venta inactiva guardando el estado tributario y enlaces XML/CDR
    const updated = await tx.venta.update({
      where: { id: venta.id },
      data: {
        activo: false,
        motivoAnulacion: input.motivo.trim(),
        anuladoPor: autorizadoPor,
        anuladoAt: nowLocal(),
        modificadoPor: input.username,
        fechaModificacion: nowLocal(),
        ...(datosSunatAnulacion
          ? {
              estadoSunat: datosSunatAnulacion.estadoSunat,
              codigoHash: datosSunatAnulacion.codigoHash,
              enlacePdfTicket: datosSunatAnulacion.enlacePdfTicket,
              enlacePdfA4: datosSunatAnulacion.enlacePdfA4,
              enlaceXmlSinFirmar: datosSunatAnulacion.enlaceXmlSinFirmar,
              enlaceXmlFirmado: datosSunatAnulacion.enlaceXmlFirmado,
            }
          : {}),
      },
    });

    // 3.4 Si la venta cobró una membresía, desactivar la suscripción asociada
    if (venta.pago) {
      await tx.suscripcion.update({ where: { id: venta.pago.suscripcionId }, data: { activo: false } });
    }

    // 3.5 Auditoría inmutable de anulación
    const motivoConSunat = datosSunatAnulacion
      ? `[SUNAT: ${datosSunatAnulacion.estadoSunat}] ${input.motivo.trim()}`
      : input.motivo.trim();

    await tx.logAnulacion.create({
      data: {
        empresaId: await empresaActual(),
        ventaId: venta.id,
        sesionId: sesion.id,
        motivo: motivoConSunat,
        anuladoPor: autorizadoPor,
        montoDevueltoEfectivo: venta.totalEfectivo,
        fecha: nowLocal(),
      },
    });

    return updated;
  });
}
