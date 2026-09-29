import "server-only";
import { prisma } from "@/lib/prisma";
import { plain } from "@/lib/serialize";
import type { TicketData } from "@/components/app/ticket";

/** Carga una venta con lo necesario para mostrar/imprimir su comprobante. */
export async function ventaTicket(id: number): Promise<TicketData> {
  const v = await prisma.venta.findUniqueOrThrow({
    where: { id },
    select: {
      id: true,
      fecha: true,
      total: true,
      tipoComprobante: true,
      serie: true,
      correlativo: true,
      clienteNombre: true,
      clienteDocumento: true,
      estadoSunat: true,
      enlacePdfTicket: true,
      enlacePdfA4: true,
      activo: true,
      detalles: { select: { cantidad: true, precioUnitario: true, subtotal: true, producto: { select: { nombre: true } } } },
      pagosVenta: { select: { metodoPago: true, monto: true } },
    },
  });
  return plain(v);
}
