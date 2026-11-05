import "server-only";
import { prisma, type Tx } from "@/lib/prisma";
import { fail } from "@/lib/action";
import { addDays, formatDateTime, nowLocal } from "@/lib/dates";
import { METODO_PAGO_LABEL, type MetodoPagoT } from "@/lib/constants";
import { empresaActual } from "@/lib/tenant";

type Db = Tx | typeof prisma;

/**
 * Normaliza un número de operación bancario / voucher:
 * elimina todos los espacios en blanco, recorta extremos y pasa a mayúsculas.
 */
export function normalizarNumeroOperacion(op: string | null | undefined): string {
  if (!op) return "";
  return op.replace(/\s+/g, "").trim().toUpperCase();
}

export type ValidarOperacionInput = {
  numeroOperacion?: string | null;
  metodoPago?: MetodoPagoT | null;
  empresaId?: number;
  excluirVentaId?: number;
  excluirSolicitudProductoId?: number;
  excluirSolicitudMembresiaId?: number;
};

/**
 * Valida que los pagos electrónicos con Yape, Plin o Transferencia tengan obligatoriamente
 * un número de operación y que dicho voucher no haya sido registrado en ventas o solicitudes
 * de la misma empresa en los últimos 30 días (antifraude de reutilización de comprobantes).
 *
 * Retorna el número de operación normalizado.
 */
export async function validarOperacionUnica(
  db: Db,
  input: ValidarOperacionInput,
): Promise<string> {
  const { numeroOperacion, metodoPago, excluirVentaId, excluirSolicitudProductoId, excluirSolicitudMembresiaId } = input;
  const opNormalizado = normalizarNumeroOperacion(numeroOperacion);

  // Exigencia obligatoria si el método es YAPE_PLIN o TRANSFERENCIA
  if (metodoPago === "YAPE_PLIN" || metodoPago === "TRANSFERENCIA") {
    if (!opNormalizado) {
      fail(`El número de operación es obligatorio para pagos con ${METODO_PAGO_LABEL[metodoPago]}.`);
    }
  }

  // Si no se proporcionó número de operación y no era obligatorio, nada que validar
  if (!opNormalizado) {
    return "";
  }

  const empresaId = input.empresaId ?? (await empresaActual());
  const hace30Dias = addDays(nowLocal(), -30);

  // 1. Validar contra ventas de los últimos 30 días
  const ventaExistente = await db.venta.findFirst({
    where: {
      empresaId,
      activo: true,
      fecha: { gte: hace30Dias },
      ...(excluirVentaId ? { id: { not: excluirVentaId } } : {}),
      OR: [
        {
          numeroOperacion: opNormalizado,
          ...(metodoPago ? { metodoPago } : {}),
        },
        {
          pagosVenta: {
            some: {
              numeroOperacion: opNormalizado,
              ...(metodoPago ? { metodoPago } : {}),
            },
          },
        },
      ],
    },
    select: {
      id: true,
      tipoComprobante: true,
      serie: true,
      correlativo: true,
      fecha: true,
      metodoPago: true,
    },
  });

  if (ventaExistente) {
    const metodoLabel = METODO_PAGO_LABEL[metodoPago ?? ventaExistente.metodoPago ?? "YAPE_PLIN"];
    const compLabel =
      ventaExistente.serie && ventaExistente.correlativo
        ? `${ventaExistente.tipoComprobante === "FACTURA" ? "Factura" : ventaExistente.tipoComprobante === "BOLETA" ? "Boleta" : "Nota de Venta"} ${ventaExistente.serie}-${ventaExistente.correlativo}`
        : `Nota de Venta #${ventaExistente.id}`;
    const fechaFmt = formatDateTime(ventaExistente.fecha);
    fail(
      `El N° de operación "${opNormalizado}" (${metodoLabel}) ya fue registrado el ${fechaFmt} en el comprobante ${compLabel}. No se permite reutilizar vouchers de pago.`
    );
  }

  // 2. Validar contra solicitudes de productos online (últimos 30 días)
  const solProd = await db.solicitudProducto.findFirst({
    where: {
      empresaId,
      numeroOperacion: opNormalizado,
      estado: { in: ["PENDIENTE", "APROBADA", "ENTREGADO"] },
      fechaSolicitud: { gte: hace30Dias },
      ...(excluirSolicitudProductoId ? { id: { not: excluirSolicitudProductoId } } : {}),
    },
    select: {
      id: true,
      fechaSolicitud: true,
      estado: true,
    },
  });

  if (solProd) {
    const fechaFmt = formatDateTime(solProd.fechaSolicitud);
    fail(
      `El N° de operación "${opNormalizado}" ya fue registrado el ${fechaFmt} en la solicitud de productos SOL-${solProd.id} (${solProd.estado.toLowerCase()}). No se permite reutilizar vouchers de pago.`
    );
  }

  // 3. Validar contra solicitudes de membresía online (últimos 30 días)
  const solMem = await db.solicitudMembresia.findFirst({
    where: {
      empresaId,
      numeroOperacion: opNormalizado,
      estado: { in: ["PENDIENTE", "APROBADA"] },
      fechaSolicitud: { gte: hace30Dias },
      ...(excluirSolicitudMembresiaId ? { id: { not: excluirSolicitudMembresiaId } } : {}),
    },
    select: {
      id: true,
      fechaSolicitud: true,
      estado: true,
    },
  });

  if (solMem) {
    const fechaFmt = formatDateTime(solMem.fechaSolicitud);
    fail(
      `El N° de operación "${opNormalizado}" ya fue registrado el ${fechaFmt} en la solicitud de membresía SOL-MEM-${solMem.id} (${solMem.estado.toLowerCase()}). No se permite reutilizar vouchers de pago.`
    );
  }

  return opNormalizado;
}

