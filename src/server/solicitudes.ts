import "server-only";
import { prisma } from "@/lib/prisma";
import { fail } from "@/lib/action";
import { addDays, nowLocal } from "@/lib/dates";
import { num } from "@/lib/serialize";
import { round2 } from "@/lib/utils";
import { mailPedidoListo, mailSolicitudMembresiaRecibida, mailSolicitudProductoRecibida, mailSolicitudMembresiaRechazada, mailSolicitudProductoRechazada } from "@/lib/integrations/email";
import { crearSuscripcion } from "@/server/suscripciones";
import { moverStock } from "@/server/inventario";
import { registrarVenta } from "@/server/ventas";
import { empresaActual } from "@/lib/tenant";
import { verificarLimite } from "@/server/limites";
import { validarOperacionUnica } from "@/server/antifraude";

export type DatosCliente = {
  dni: string;
  nombreCompleto: string;
  telefono: string;
  email: string;
  numeroOperacion: string;
  comprobanteUrl: string;
};

// ─────────────── Público (catálogo) ───────────────

export async function crearSolicitudMembresia(d: DatosCliente & { membresiaId: number }) {
  const opNormalizado = await validarOperacionUnica(prisma, {
    numeroOperacion: d.numeroOperacion,
    metodoPago: "TRANSFERENCIA",
  });
  const m = await prisma.membresia.findUnique({ where: { id: d.membresiaId } });
  if (!m || m.estado !== "DISPONIBLE" || !m.mostrarEnCatalogo) fail("El plan seleccionado no está disponible.");
  const sol = await prisma.solicitudMembresia.create({
    data: { empresaId: await empresaActual(),
      dni: d.dni,
      nombreCompleto: d.nombreCompleto,
      telefono: d.telefono,
      email: d.email,
      numeroOperacion: opNormalizado,
      comprobanteUrl: d.comprobanteUrl,
      membresiaId: m.id,
      estado: "PENDIENTE",
      fechaSolicitud: nowLocal(),
    },
  });
  // Enviar confirmación al correo del cliente (sin código, solo info del plan)
  await mailSolicitudMembresiaRecibida({
    id: sol.id,
    nombreCompleto: d.nombreCompleto,
    email: d.email,
    nombrePlan: m.nombre,
    duracionDias: m.duracionDias,
    precio: Number(m.precio),
    numeroOperacion: opNormalizado,
  });
  return sol;
}

/** Crea el pedido y reserva el stock inmediatamente. El total se calcula con precios del servidor. */
export async function crearSolicitudProducto(d: DatosCliente & { items: { productoId: number; cantidad: number }[] }) {
  if (!d.items.length) fail("El pedido debe incluir al menos un producto.");

  // Guardamos datos para el email fuera de la transacción
  let itemsParaMail: { cantidad: number; precioUnitario: number; nombre: string }[] = [];
  let totalCalculado = 0;
  let opFinal = "";

  const sol = await prisma.$transaction(async (tx) => {
    const opNormalizado = await validarOperacionUnica(tx, {
      numeroOperacion: d.numeroOperacion,
      metodoPago: "YAPE_PLIN",
    });
    opFinal = opNormalizado;
    const productos = await tx.producto.findMany({ where: { id: { in: d.items.map((i) => i.productoId) }, activo: true } });
    const items = d.items.map((i) => {
      const p = productos.find((x) => x.id === i.productoId);
      if (!p) fail("Uno de los productos ya no está disponible.");
      return { producto: p, cantidad: i.cantidad, precioUnitario: num(p.precio) };
    });
    totalCalculado = round2(items.reduce((a, i) => a + i.cantidad * i.precioUnitario, 0));
    itemsParaMail = items.map((i) => ({ cantidad: i.cantidad, precioUnitario: i.precioUnitario, nombre: i.producto.nombre }));

    const creado = await tx.solicitudProducto.create({
      data: { empresaId: await empresaActual(),
        dni: d.dni,
        nombreCompleto: d.nombreCompleto,
        telefono: d.telefono,
        email: d.email,
        numeroOperacion: opNormalizado,
        comprobanteUrl: d.comprobanteUrl,
        total: totalCalculado,
        estado: "PENDIENTE",
        fechaSolicitud: nowLocal(),
        items: {
          create: items.map((i) => ({ productoId: i.producto.id, cantidad: i.cantidad, precioUnitario: i.precioUnitario })),
        },
      },
    });
    for (const i of items) {
      await moverStock(tx, {
        productoId: i.producto.id,
        tipo: "SALIDA",
        cantidad: i.cantidad,
        motivo: "Reserva pedido online",
        referencia: `SOL-${creado.id}`,
      });
    }
    return creado;
  });

  // Enviar código SOL al correo del cliente, fuera de la transacción y con await
  await mailSolicitudProductoRecibida({
    id: sol.id,
    nombreCompleto: d.nombreCompleto,
    email: d.email,
    total: totalCalculado,
    numeroOperacion: d.numeroOperacion,
    items: itemsParaMail,
  });

  return sol;
}

// ─────────────── Gestión interna ───────────────

export async function aprobarSolicitudMembresia(id: number, username: string) {
  const sol = await prisma.solicitudMembresia.findUnique({ where: { id } });
  if (!sol) fail("Solicitud no encontrada.");
  if (sol.estado !== "PENDIENTE") fail("La solicitud ya no se encuentra pendiente.");

  // Validación antifraude al momento de aprobar
  await validarOperacionUnica(prisma, {
    numeroOperacion: sol.numeroOperacion,
    metodoPago: "TRANSFERENCIA",
    excluirSolicitudMembresiaId: sol.id,
  });

  let socio = await prisma.socio.findFirst({ where: { dni: sol.dni } });
  // Un socio nuevo o reactivado cuenta para el límite del plan
  if (!socio || socio.estado === "INACTIVO") await verificarLimite("socios");
  if (!socio) {
    socio = await prisma.socio.create({
      data: { empresaId: await empresaActual(),
        dni: sol.dni,
        nombreCompleto: sol.nombreCompleto,
        telefono: sol.telefono,
        email: sol.email,
        estado: "ACTIVO",
        creadoPor: username,
        fechaCreacion: nowLocal(),
      },
    });
  } else if (socio.estado === "INACTIVO") {
    socio = await prisma.socio.update({ where: { id: socio.id }, data: { estado: "ACTIVO" } });
  }

  await crearSuscripcion({
    socioId: socio.id,
    membresiaId: sol.membresiaId,
    pagoTotal: true,
    metodoPago: "TRANSFERENCIA",
    tipoComprobante: "NOTA_VENTA",
    numeroOperacion: sol.numeroOperacion,
    username,
  });

  return prisma.solicitudMembresia.update({ where: { id }, data: { estado: "APROBADA" } });
}

export async function rechazarSolicitudMembresia(id: number, motivo?: string) {
  const sol = await prisma.solicitudMembresia.findUnique({ where: { id }, include: { membresia: true } });
  if (!sol) fail("Solicitud no encontrada.");
  if (sol.estado !== "PENDIENTE") fail("La solicitud ya no se encuentra pendiente.");
  const updated = await prisma.solicitudMembresia.update({ where: { id }, data: { estado: "RECHAZADA" } });

  await mailSolicitudMembresiaRechazada({
    nombreCompleto: updated.nombreCompleto,
    email: updated.email,
    nombrePlan: sol.membresia.nombre,
    motivo,
  });

  return updated;
}

export async function aprobarSolicitudProducto(id: number, username: string) {
  const result = await prisma.$transaction(async (tx) => {
    const sol = await tx.solicitudProducto.findUnique({ where: { id }, include: { items: true } });
    if (!sol) fail("Solicitud no encontrada.");
    if (sol.estado !== "PENDIENTE") fail("La solicitud ya no se encuentra pendiente.");
    if (!sol.items.length) fail("La solicitud no tiene productos asociados.");

    let ventaId = sol.ventaId;
    if (!ventaId) {
      // Validación antifraude al momento de aprobar
      await validarOperacionUnica(tx, {
        numeroOperacion: sol.numeroOperacion,
        metodoPago: "YAPE_PLIN",
        excluirSolicitudProductoId: sol.id,
      });

      const socio = await tx.socio.findFirst({ where: { dni: sol.dni }, select: { id: true } });
      const venta = await registrarVenta(tx, {
        socioId: socio?.id ?? null,
        pagos: [{ metodoPago: "YAPE_PLIN", monto: num(sol.total), numeroOperacion: sol.numeroOperacion }],
        detalles: sol.items.map((i) => ({ productoId: i.productoId, cantidad: i.cantidad, precioUnitario: num(i.precioUnitario) })),
        tipoComprobante: "NOTA_VENTA",
        clienteNombre: sol.nombreCompleto,
        clienteDocumento: sol.dni,
        descontarStock: false, // ya reservado al crear la solicitud
        username,
        numeroOperacion: sol.numeroOperacion,
        excluirSolicitudProductoId: sol.id,
      });
      ventaId = venta.id;
    }
    return tx.solicitudProducto.update({
      where: { id },
      data: { estado: "APROBADA", ventaId },
      include: { items: { include: { producto: true } } },
    });
  });

  mailPedidoListo({
    ...result,
    total: num(result.total),
    items: result.items.map((i) => ({ ...i, precioUnitario: num(i.precioUnitario) })),
  });
  return result;
}

/**
 * Libera de forma atómica el stock reservado de los productos y actualiza el estado de la solicitud.
 * No requiere sesión de caja abierta porque no genera ingresos monetarios.
 */
async function liberarStock(id: number, estado: "RECHAZADA" | "EXPIRADA", motivoInventario?: string) {
  return prisma.$transaction(async (tx) => {
    const sol = await tx.solicitudProducto.findUnique({ where: { id }, include: { items: true } });
    if (!sol) fail("Solicitud no encontrada.");
    if (sol.estado !== "PENDIENTE") fail("La solicitud ya no se encuentra pendiente.");
    for (const i of sol.items) {
      await moverStock(tx, {
        productoId: i.productoId,
        tipo: "ENTRADA",
        cantidad: i.cantidad,
        motivo:
          motivoInventario ||
          (estado === "EXPIRADA"
            ? "Liberación de reserva (pedido expirado > 24h)"
            : "Liberación de reserva (pedido rechazado)"),
        referencia: `SOL-${sol.id}`,
      });
    }
    return tx.solicitudProducto.update({ where: { id }, data: { estado } });
  });
}

/**
 * Rechaza un pedido online en estado PENDIENTE exigiendo obligatoriamente un motivo de rechazo.
 * Libera de inmediato el stock reservado devolviéndolo al inventario general.
 * No requiere sesión de caja abierta.
 */
export async function rechazarSolicitudProducto(id: number, motivoRechazo: string) {
  if (!motivoRechazo?.trim()) {
    fail("Debe indicar obligatoriamente el motivo del rechazo del pedido.");
  }
  const result = await liberarStock(id, "RECHAZADA", `Rechazo de pedido: ${motivoRechazo.trim()}`);
  await mailSolicitudProductoRechazada({
    id: result.id,
    nombreCompleto: result.nombreCompleto,
    email: result.email,
    motivo: motivoRechazo.trim(),
  });
  return result;
}

export const rechazarSolicitud = rechazarSolicitudProducto;

export async function entregarSolicitudProducto(id: number) {
  const sol = await prisma.solicitudProducto.findUnique({ where: { id } });
  if (!sol) fail("Solicitud no encontrada.");
  if (sol.estado !== "APROBADA") fail("La solicitud debe estar APROBADA para poder ser entregada.");
  return prisma.solicitudProducto.update({ where: { id }, data: { estado: "ENTREGADO" } });
}

/**
 * Expiración automática (TTL): busca solicitudes en estado PENDIENTE con más de 24 horas de antigüedad,
 * las pasa a estado EXPIRADA y libera el stock reservado de forma atómica mediante prisma.$transaction.
 */
export async function expirarSolicitudesPendientes() {
  const limite = addDays(nowLocal(), -1); // 24 horas atrás
  const viejas = await prisma.solicitudProducto.findMany({
    where: { estado: "PENDIENTE", fechaSolicitud: { lt: limite } },
    select: { id: true },
  });
  let n = 0;
  for (const s of viejas) {
    try {
      const result = await liberarStock(s.id, "EXPIRADA");
      await mailSolicitudProductoRechazada({
        id: result.id,
        nombreCompleto: result.nombreCompleto,
        email: result.email,
        motivo: "El pedido expiró automáticamente al superar el plazo máximo de 24 horas sin confirmación de pago.",
      });
      n++;
    } catch (e) {
      console.error("No se pudo expirar SOL-" + s.id, e);
    }
  }

  // Expirar también solicitudes de membresía con más de 24h pendientes
  await prisma.solicitudMembresia.updateMany({
    where: { estado: "PENDIENTE", fechaSolicitud: { lt: limite } },
    data: { estado: "EXPIRADA" },
  });

  return n;
}

export const expirarSolicitudesProducto = expirarSolicitudesPendientes;
