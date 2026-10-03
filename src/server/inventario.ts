import "server-only";
import type { Tx } from "@/lib/prisma";
import { fail } from "@/lib/action";
import { nowLocal } from "@/lib/dates";
import { empresaActual } from "@/lib/tenant";

/**
 * Único punto de modificación de stock: actualiza el producto y registra el
 * movimiento en el kardex (movimientos_inventario).
 *  - ENTRADA suma, SALIDA resta (falla si no alcanza), AJUSTE fija el stock al valor dado.
 */
export async function moverStock(
  tx: Tx,
  m: {
    productoId: number;
    tipo: "ENTRADA" | "SALIDA" | "AJUSTE";
    cantidad: number;
    motivo?: string | null;
    referencia?: string | null;
  },
) {
  if (!Number.isInteger(m.cantidad) || m.cantidad < 0 || (m.tipo !== "AJUSTE" && m.cantidad === 0)) {
    fail("La cantidad debe ser un número entero mayor a cero.");
  }
  const p = await tx.producto.findUnique({ where: { id: m.productoId } });
  if (!p) fail("Producto no encontrado.");

  let nuevo: number;
  if (m.tipo === "ENTRADA") {
    nuevo = p.stock + m.cantidad;
  } else if (m.tipo === "SALIDA") {
    // Actualización condicional para evitar stock negativo en ventas concurrentes
    const r = await tx.producto.updateMany({
      where: { id: p.id, stock: { gte: m.cantidad } },
      data: { stock: { decrement: m.cantidad } },
    });
    if (r.count === 0) {
      fail(`Stock insuficiente para ${p.nombre} (pedido: ${m.cantidad}, disponible: ${p.stock}).`);
    }
    nuevo = p.stock - m.cantidad;
  } else {
    nuevo = m.cantidad;
  }

  if (m.tipo !== "SALIDA") {
    await tx.producto.update({ where: { id: p.id }, data: { stock: nuevo } });
  }

  return tx.movimientoInventario.create({
    data: { empresaId: await empresaActual(),
      productoId: p.id,
      tipo: m.tipo,
      cantidad: m.cantidad,
      stockAnterior: p.stock,
      stockNuevo: nuevo,
      motivo: m.motivo ?? null,
      referencia: m.referencia ?? null,
      fechaCreacion: nowLocal(),
    },
  });
}
