import "server-only";
import { prisma, type Tx } from "@/lib/prisma";
import { fail } from "@/lib/action";
import { addDays, daysBetween, nowLocal, today, formatDate, parseISODate } from "@/lib/dates";
import { num } from "@/lib/serialize";
import { PRODUCTO_MEMBRESIA, type MetodoPagoT, type TipoComprobanteT } from "@/lib/constants";
import { mailConfirmacionPlan } from "@/lib/integrations/email";
import { procesarComprobante, registrarVenta } from "@/server/ventas";
import { empresaActual } from "@/lib/tenant";

type Db = Tx | typeof prisma;

/** Descongela automáticamente si el último congelamiento ya terminó. */
async function autoDescongelar(db: Db, susId: number) {
  const sus = await db.suscripcion.findUnique({ where: { id: susId } });
  if (!sus?.estaCongelada) return sus;
  const ultimo = await db.congelamiento.findFirst({ where: { suscripcionId: susId }, orderBy: { id: "desc" } });
  if (ultimo && today() > ultimo.fechaFin) {
    return aplicarDescongelamiento(db, sus.id, ultimo.fechaFin);
  }
  return sus;
}

/** Suscripciones congeladas cuyo periodo terminó: se descongelan (extendiendo la fecha fin). */
export async function descongelarVencidas() {
  const congeladas = await prisma.suscripcion.findMany({ where: { estaCongelada: true, activo: true }, select: { id: true } });
  for (const s of congeladas) await autoDescongelar(prisma, s.id);
}

async function productoMembresia(tx: Tx) {
  const existente = await tx.producto.findFirst({ where: { nombre: PRODUCTO_MEMBRESIA } });
  if (existente) return existente;
  const cat =
    (await tx.categoriaProducto.findFirst({ where: { nombre: "OTRO" } })) ??
    (await tx.categoriaProducto.create({ data: { empresaId: await empresaActual(), nombre: "OTRO" } }));
  return tx.producto.create({
    data: { empresaId: await empresaActual(),
      nombre: PRODUCTO_MEMBRESIA,
      categoriaId: cat.id,
      descripcion: "Servicio de venta de plan de membresía",
      precio: 1,
      stock: 999999,
      activo: true,
    },
  });
}

/**
 * Registra un cobro sobre una suscripción: marca PAGADO, avanza el próximo cobro
 * y genera la Venta correspondiente en la caja abierta.
 */
export async function registrarPago(
  tx: Tx,
  input: {
    suscripcionId: number;
    metodoPago: MetodoPagoT;
    comentario?: string | null;
    monto?: number | null;
    tipoComprobante?: TipoComprobanteT;
    clienteNombre?: string | null;
    clienteDocumento?: string | null;
    username: string;
    numeroOperacion?: string | null;
  },
) {
  const sus = await tx.suscripcion.findUnique({
    where: { id: input.suscripcionId },
    include: { membresia: true, socio: true },
  });
  if (!sus) fail("Suscripción no encontrada.");
  if (!sus.activo) fail("La suscripción está anulada.");

  const m = sus.membresia;
  const frecuencia = m.frecuenciaCobroDias ?? 0;
  let proximoCobro: Date;
  if (frecuencia > 0 && m.duracionDias > frecuencia) {
    const base = sus.fechaProximoCobro ?? today();
    const siguiente = addDays(base, frecuencia);
    proximoCobro = siguiente >= sus.fechaFin ? sus.fechaFin : siguiente;
  } else {
    proximoCobro = sus.fechaFin;
  }

  const montoOficial = m.precioCuota != null && frecuencia > 0 ? num(m.precioCuota) : num(m.precio);
  const monto = input.monto && input.monto > 0 ? input.monto : montoOficial;

  await tx.suscripcion.update({
    where: { id: sus.id },
    data: { estadoPago: "PAGADO", fechaProximoCobro: proximoCobro },
  });

  const prod = await productoMembresia(tx);
  const venta = await registrarVenta(tx, {
    socioId: sus.socioId,
    pagos: [{ metodoPago: input.metodoPago, monto, numeroOperacion: input.numeroOperacion }],
    detalles: [{ productoId: prod.id, cantidad: 1, precioUnitario: monto }],
    tipoComprobante: input.tipoComprobante ?? "NOTA_VENTA",
    clienteNombre: input.clienteNombre?.trim() || sus.socio.nombreCompleto,
    clienteDocumento: input.clienteDocumento?.trim() || sus.socio.dni,
    username: input.username,
    numeroOperacion: input.numeroOperacion,
  });

  return tx.pago.create({
    data: { empresaId: await empresaActual(),
      suscripcionId: sus.id,
      monto,
      fechaPago: nowLocal(),
      metodoPago: input.metodoPago,
      comentario: input.comentario || null,
      ventaId: venta.id,
    },
  });
}

export type NuevaSuscripcion = {
  socioId: number;
  membresiaId: number;
  fechaInicio?: string | null;
  pagoTotal: boolean;
  /** false = se registra con deuda (PENDIENTE) sin cobrar ahora. */
  cobrarAhora?: boolean;
  metodoPago: MetodoPagoT;
  tipoComprobante: TipoComprobanteT;
  clienteNombre?: string | null;
  clienteDocumento?: string | null;
  numeroOperacion?: string | null;
  enviarCorreo?: boolean;
  username: string;
};

/**
 * Crea una suscripción. Si el socio tiene un plan vigente, la nueva se encola
 * a partir del día siguiente a su vencimiento.
 */
export async function crearSuscripcion(input: NuevaSuscripcion) {
  const { suscripcion, ventaId } = await prisma.$transaction(
    async (tx) => {
      const socio = await tx.socio.findUnique({ where: { id: input.socioId } });
      if (!socio) fail("Socio no encontrado.");
      if (socio.estado === "INACTIVO") fail("El socio está inactivo. Reactívalo antes de venderle un plan.");
      const m = await tx.membresia.findUnique({ where: { id: input.membresiaId } });
      if (!m) fail("Plan no encontrado.");

      const ultima = await tx.suscripcion.findFirst({
        where: { socioId: socio.id, activo: true },
        orderBy: { fechaFin: "desc" },
      });
      let inicio: Date;
      if (ultima && ultima.fechaFin >= today()) {
        inicio = addDays(ultima.fechaFin, 1);
      } else {
        inicio = input.fechaInicio ? (parseISODate(input.fechaInicio) ?? today()) : today();
      }
      const hoy = today();
      if (ultima && ultima.fechaFin >= hoy) {
        const minInicio = addDays(ultima.fechaFin, 1);
        if (inicio < minInicio) {
          fail(`El socio ya tiene un plan vigente hasta el ${formatDate(ultima.fechaFin)}. El nuevo plan no puede iniciar antes del ${formatDate(minInicio)}.`);
        }
      } else if (inicio < hoy) {
        fail(`La fecha de inicio no puede ser anterior a la fecha de hoy (${formatDate(hoy)}).`);
      }
      const fin = addDays(inicio, m.duracionDias);
      if (fin <= hoy) {
        fail("La fecha de vencimiento calculada no puede ser anterior o igual a hoy.");
      }

      const fraccionado = !input.pagoTotal && m.precioCuota != null && (m.frecuenciaCobroDias ?? 0) > 0;
      const cobrar = input.cobrarAhora !== false;

      const sus = await tx.suscripcion.create({
        data: { empresaId: await empresaActual(),
          socioId: socio.id,
          membresiaId: m.id,
          fechaInicio: inicio,
          fechaFin: fin,
          estadoPago: cobrar ? "PAGADO" : "PENDIENTE",
          fechaProximoCobro: fraccionado ? addDays(inicio, m.frecuenciaCobroDias!) : fin,
        },
      });

      let ventaId: number | null = null;
      if (cobrar) {
        const montoPago = input.pagoTotal ? num(m.precio) : m.precioCuota != null ? num(m.precioCuota) : num(m.precio);
        // Primer cobro: el próximo cobro ya fue calculado al crear, se registra el pago sin avanzarlo.
        const prod = await productoMembresia(tx);
        const venta = await registrarVenta(tx, {
          socioId: socio.id,
          pagos: [{ metodoPago: input.metodoPago, monto: montoPago, numeroOperacion: input.numeroOperacion }],
          detalles: [{ productoId: prod.id, cantidad: 1, precioUnitario: montoPago }],
          tipoComprobante: input.tipoComprobante,
          clienteNombre: input.clienteNombre?.trim() || socio.nombreCompleto,
          clienteDocumento: input.clienteDocumento?.trim() || socio.dni,
          username: input.username,
          numeroOperacion: input.numeroOperacion,
        });
        await tx.pago.create({
          data: { empresaId: await empresaActual(),
            suscripcionId: sus.id,
            monto: montoPago,
            fechaPago: nowLocal(),
            metodoPago: input.metodoPago,
            comentario: input.numeroOperacion
              ? `Pago inicial de suscripción (Op. ${input.numeroOperacion})`
              : "Pago inicial de suscripción",
            ventaId: venta.id,
          },
        });
        ventaId = venta.id;
      }
      return { suscripcion: sus, ventaId };
    },
    { timeout: 20_000 },
  );

  if (ventaId && input.tipoComprobante !== "NOTA_VENTA") {
    await procesarComprobante(ventaId).catch((e) => console.error("Emisión SUNAT", e));
  }

  if (input.enviarCorreo !== false) {
    const full = await prisma.suscripcion.findUnique({
      where: { id: suscripcion.id },
      include: { socio: true, membresia: true },
    });
    if (full) {
      mailConfirmacionPlan(
        { ...full, membresia: { ...full.membresia, precio: num(full.membresia.precio) } },
        input.numeroOperacion,
      );
    }
  }

  return { suscripcion, ventaId };
}

export async function cobrarCuota(input: {
  suscripcionId: number;
  metodoPago: MetodoPagoT;
  comentario?: string | null;
  tipoComprobante: TipoComprobanteT;
  clienteNombre?: string | null;
  clienteDocumento?: string | null;
  username: string;
  numeroOperacion?: string | null;
}) {
  const pago = await prisma.$transaction((tx) => registrarPago(tx, input), { timeout: 20_000 });
  if (pago.ventaId && input.tipoComprobante !== "NOTA_VENTA") {
    await procesarComprobante(pago.ventaId).catch((e) => console.error("Emisión SUNAT", e));
  }
  return pago;
}

export async function congelar(input: { suscripcionId: number; fechaInicio?: string | null; dias: number; motivo: string }) {
  if (!input.motivo.trim()) fail("Indique el motivo del congelamiento.");
  if (!(input.dias >= 1 && input.dias <= 180)) fail("Los días de congelamiento deben estar entre 1 y 180.");
  return prisma.$transaction(async (tx) => {
    const sus = await tx.suscripcion.findUnique({ where: { id: input.suscripcionId }, include: { membresia: true } });
    if (!sus) fail("Suscripción no encontrada.");
    if (!sus.membresia.permiteCongelamiento) fail("Las políticas de este plan no permiten congelamientos.");
    if (sus.estaCongelada) fail("La suscripción ya se encuentra congelada.");
    if (sus.fechaFin < today()) fail("No se puede congelar una suscripción vencida.");

    const inicio = input.fechaInicio ? (parseISODate(input.fechaInicio) ?? today()) : today();
    if (inicio < today()) fail("La fecha de inicio del congelamiento no puede ser anterior a hoy.");
    if (inicio >= sus.fechaFin) fail("No se puede congelar a partir de una fecha posterior o igual al vencimiento de la suscripción.");
    await tx.suscripcion.update({
      where: { id: sus.id },
      data: { estaCongelada: true, fechaCongelacion: inicio, motivoCongelacion: input.motivo.trim() },
    });
    return tx.congelamiento.create({
      data: { empresaId: await empresaActual(), suscripcionId: sus.id, fechaInicio: inicio, fechaFin: addDays(inicio, input.dias), motivo: input.motivo.trim() },
    });
  });
}

async function aplicarDescongelamiento(db: Db, id: number, hasta: Date) {
  const sus = await db.suscripcion.findUniqueOrThrow({ where: { id } });
  if (!sus.estaCongelada || !sus.fechaCongelacion) return sus;
  const dias = Math.max(0, daysBetween(sus.fechaCongelacion, hasta));
  const updated = await db.suscripcion.update({
    where: { id },
    data: {
      fechaFin: addDays(sus.fechaFin, dias),
      fechaProximoCobro: sus.fechaProximoCobro ? addDays(sus.fechaProximoCobro, dias) : null,
      diasAcumuladosPausa: sus.diasAcumuladosPausa + dias,
      estaCongelada: false,
      fechaCongelacion: null,
      motivoCongelacion: null,
    },
  });
  const ultimo = await db.congelamiento.findFirst({ where: { suscripcionId: id }, orderBy: { id: "desc" } });
  if (ultimo) await db.congelamiento.update({ where: { id: ultimo.id }, data: { fechaFin: hasta } });
  return updated;
}

export async function descongelar(id: number) {
  const sus = await prisma.suscripcion.findUnique({ where: { id } });
  if (!sus) fail("Suscripción no encontrada.");
  if (!sus.estaCongelada) fail("La suscripción no está congelada.");
  return prisma.$transaction((tx) => aplicarDescongelamiento(tx, id, today()));
}

export async function setActivo(id: number, activo: boolean) {
  return prisma.suscripcion.update({ where: { id }, data: { activo } });
}

/**
 * Verifica si el socio puede ingresar hoy. Devuelve la suscripción vigente o lanza
 * un error "ACCESO DENEGADO. ...".
 */
export async function validarAcceso(socioId: number) {
  const hoy = today();
  const vigentes = await prisma.suscripcion.findMany({
    where: {
      socioId,
      activo: true,
      fechaInicio: { lte: hoy },
      fechaFin: { gte: hoy },
    },
    orderBy: { fechaFin: "desc" },
  });

  if (!vigentes.length) {
    const futura = await prisma.suscripcion.findFirst({
      where: { socioId, activo: true, fechaInicio: { gt: hoy } },
      orderBy: { fechaInicio: "asc" },
    });
    if (futura) fail(`ACCESO DENEGADO. Su plan inicia recién a partir del ${formatDate(futura.fechaInicio)}.`);
    const ultima = await prisma.suscripcion.findFirst({ where: { socioId, activo: true }, orderBy: { fechaFin: "desc" } });
    if (ultima) fail(`ACCESO DENEGADO. La membresía se encuentra VENCIDA desde el ${formatDate(ultima.fechaFin)}.`);
    fail("ACCESO DENEGADO. El socio no posee una suscripción activa para el día de hoy.");
  }

  const sus = await autoDescongelar(prisma, vigentes[0].id);
  if (!sus) fail("ACCESO DENEGADO. Suscripción no encontrada.");
  if (sus.estaCongelada) fail("ACCESO DENEGADO. La suscripción se encuentra congelada.");
  if (sus.estadoPago === "PENDIENTE" || sus.estadoPago === "VENCIDO") {
    fail("ACCESO DENEGADO. El socio presenta una DEUDA pendiente en su plan actual.");
  }
  const limite = sus.fechaProximoCobro ?? sus.fechaFin;
  // Igual que el sistema anterior: el día de la fecha de cobro/fin ya no se permite el ingreso.
  if (limite <= hoy) {
    fail(`ACCESO DENEGADO. Debe regularizar su mensualidad. Fecha de cobro vencida el ${formatDate(limite)}.`);
  }
  return sus;
}

