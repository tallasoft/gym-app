import "server-only";
import bcrypt from "bcryptjs";
import { prisma, type Tx } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import { fail } from "@/lib/action";
import { nowLocal } from "@/lib/dates";
import { round2 } from "@/lib/utils";
import { num } from "@/lib/serialize";
import { ROL_ADMIN } from "@/lib/permissions";
import { PRODUCTO_MEMBRESIA, UMBRAL_ACUMULADO_EGRESOS_SIN_PIN, UMBRAL_EGRESO_SIN_PIN } from "@/lib/constants";
import { empresaActual } from "@/lib/tenant";

type Db = Tx | typeof prisma;

export async function getSesionActiva(db: Db = prisma) {
  return db.sesionCaja.findFirst({
    where: {
      estado: "ABIERTA",
    },
    orderBy: { id: "desc" },
  });
}

export async function requireSesionActiva(db: Db = prisma) {
  const s = await getSesionActiva(db);
  if (!s) fail("No se pueden registrar transacciones: no hay una sesión de caja abierta.");
  return s;
}

// Protección contra fuerza bruta en verificación de PIN administrativo
const pinFails = new Map<number, { count: number; lockedUntil: number }>();

/**
 * Valida el PIN contra los administradores activos. Devuelve el username del admin.
 * Incluye protección contra fuerza bruta (bloqueo tras 5 intentos fallidos).
 */
export async function validarPinAdmin(pin: string | null | undefined, db: Db = prisma): Promise<string> {
  if (!pin?.trim()) fail("Se requiere el PIN de administrador para esta operación.");
  const empresaId = await empresaActual();
  const now = Date.now();
  const record = pinFails.get(empresaId);

  if (record && record.lockedUntil > now) {
    const mins = Math.ceil((record.lockedUntil - now) / 60000);
    fail(`Demasiados intentos erróneos de PIN de administrador. Operación bloqueada por ${mins} minuto(s) por seguridad.`);
  }

  const admins = await db.usuario.findMany({
    where: { activo: true, pinAdmin: { not: null }, rol: { nombre: ROL_ADMIN } },
    select: { username: true, pinAdmin: true },
  });
  for (const a of admins) {
    if (a.pinAdmin && (await bcrypt.compare(pin, a.pinAdmin))) {
      pinFails.delete(empresaId);
      return a.username;
    }
  }

  const prev = pinFails.get(empresaId);
  const newCount = (prev?.count ?? 0) + 1;
  if (newCount >= 5) {
    pinFails.set(empresaId, { count: 0, lockedUntil: now + 2 * 60 * 1000 });
    fail("PIN incorrecto. Has superado el límite de 5 intentos. Operación bloqueada por 2 minutos.");
  } else {
    pinFails.set(empresaId, { count: newCount, lockedUntil: 0 });
    fail(`PIN de administrador incorrecto o no autorizado. (Intento ${newCount} de 5).`);
  }
}

export type ResumenCaja = {
  sesionId: number;
  turno: string;
  aperturaAt: Date;
  montoInicial: number;
  detalle: Record<string, number>;
  ingresosPlanes: number;
  ingresosProductos: number;
  totalIngresos: number;
  totalIngresosExtra: number;
  totalEgresos: number;
  totalRetiros: number;
  totalMovimientos: number;
  cantidadVentas: number;
  montoEsperadoEfectivo: number;
};

/**
 * Resumen de ingresos de la sesión. Todos los cobros (productos y planes) generan
 * una Venta con sus PagoVenta, así que solo se suman pagos_venta (el sistema anterior
 * sumaba además la tabla pagos y duplicaba los cobros de planes).
 */
export async function construirResumen(sesionId: number, db: Db = prisma): Promise<ResumenCaja> {
  const sesion = await db.sesionCaja.findUniqueOrThrow({ where: { id: sesionId } });

  const [porMetodo, ventas, movimientos] = await Promise.all([
    db.pagoVenta.groupBy({
      by: ["metodoPago"],
      where: { venta: { sesionId, activo: true } },
      _sum: { monto: true },
    }),
    db.venta.findMany({
      where: { sesionId, activo: true },
      select: { total: true, pago: { select: { id: true } } },
    }),
    db.movimientoCaja.findMany({
      where: { sesionId },
      select: { tipo: true, monto: true, descripcion: true },
    }),
  ]);

  const detalle: Record<string, number> = {};
  let totalIngresos = 0;
  for (const row of porMetodo) {
    const m = num(row._sum.monto);
    detalle[row.metodoPago] = round2(m);
    totalIngresos += m;
  }
  let ingresosPlanes = 0;
  let ingresosProductos = 0;
  for (const v of ventas) {
    if (v.pago) ingresosPlanes += num(v.total);
    else ingresosProductos += num(v.total);
  }
  let totalIngresosExtra = 0;
  let totalEgresos = 0;
  let totalRetiros = 0;
  for (const m of movimientos) {
    const val = num(m.monto);
    if (m.descripcion.startsWith("[INGRESO_EXTRA]")) {
      totalIngresosExtra += val;
    } else if (m.tipo === "EGRESO") {
      totalEgresos += val;
    } else if (m.tipo === "RETIRO_FONDOS") {
      totalRetiros += val;
    }
  }
  const totalMovimientos = totalEgresos + totalRetiros;
  const efectivo = detalle.EFECTIVO ?? 0;

  return {
    sesionId,
    turno: sesion.turno,
    aperturaAt: sesion.aperturaAt,
    montoInicial: num(sesion.montoInicial),
    detalle,
    ingresosPlanes: round2(ingresosPlanes),
    ingresosProductos: round2(ingresosProductos),
    totalIngresos: round2(totalIngresos),
    totalIngresosExtra: round2(totalIngresosExtra),
    totalEgresos: round2(totalEgresos),
    totalRetiros: round2(totalRetiros),
    totalMovimientos: round2(totalMovimientos),
    cantidadVentas: ventas.length,
    montoEsperadoEfectivo: round2(num(sesion.montoInicial) + efectivo + totalIngresosExtra - (totalEgresos + totalRetiros)),
  };
}

export async function abrirSesion(input: {
  username: string;
  montoInicial: number;
  turno: string;
  observaciones?: string | null;
  pinAdmin?: string | null;
}) {
  if (input.montoInicial < 0) fail("El monto inicial no puede ser negativo.");

  return prisma.$transaction(
    async (tx) => {
      const abierta = await getSesionActiva(tx);
      if (abierta) {
        fail(
          `Ya hay una sesión abierta (turno ${abierta.turno}, aperturada por ${abierta.username}). Ciérrela antes de abrir otra.`,
        );
      }

      const ultimaCerrada = await tx.sesionCaja.findFirst({
        where: { estado: { not: "ABIERTA" } },
        orderBy: { cierreAt: "desc" },
        select: { id: true, turno: true, username: true, fondoParaSiguiente: true, cierreAt: true },
      });

      let observacionesFinal = input.observaciones?.trim() || null;

      if (ultimaCerrada && ultimaCerrada.fondoParaSiguiente !== null) {
        const fondoEsperado = num(ultimaCerrada.fondoParaSiguiente);
        const diferencia = round2(input.montoInicial - fondoEsperado);
        if (diferencia !== 0) {
          if (!input.observaciones?.trim()) {
            fail(
              `El monto inicial (S/ ${input.montoInicial.toFixed(2)}) no coincide con el fondo dejado por el turno anterior (S/ ${fondoEsperado.toFixed(2)}). Debe indicar obligatoriamente el motivo en observaciones.`,
            );
          }
          if (!input.pinAdmin?.trim()) {
            fail(
              `Discrepancia detectada con el fondo anterior (Esperado: S/ ${fondoEsperado.toFixed(2)}, Ingresado: S/ ${input.montoInicial.toFixed(2)}). Se requiere el PIN de Administrador para autorizar la apertura.`,
            );
          }
          const admin = await validarPinAdmin(input.pinAdmin, tx);
          const difTexto = diferencia > 0 ? `+S/ ${diferencia.toFixed(2)}` : `-S/ ${Math.abs(diferencia).toFixed(2)}`;
          observacionesFinal = `[DISCREPANCIA APERTURA: Esperado S/ ${fondoEsperado.toFixed(2)}, Declarado S/ ${input.montoInicial.toFixed(2)} (${difTexto}) | Admin: ${admin}]: ${input.observaciones.trim()}`;
        }
      }

      return tx.sesionCaja.create({
        data: {
          empresaId: await empresaActual(),
          username: input.username,
          turno: input.turno?.trim() || "General",
          montoInicial: input.montoInicial,
          aperturaAt: nowLocal(),
          estado: "ABIERTA",
          observaciones: observacionesFinal,
        },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 15_000 },
  );
}

export async function cerrarSesion(input: {
  sesionId: number;
  montoFinalReal: number;
  fondoParaSiguiente: number;
  observaciones?: string | null;
}) {
  if (input.montoFinalReal < 0) fail("El monto físico contado no puede ser negativo.");
  if (input.fondoParaSiguiente < 0) fail("El fondo para el siguiente turno no puede ser negativo.");
  if (input.fondoParaSiguiente > input.montoFinalReal) {
    fail("El fondo para el siguiente turno no puede superar el efectivo contado.");
  }

  return prisma.$transaction(async (tx) => {
    const sesion = await tx.sesionCaja.findUnique({ where: { id: input.sesionId } });
    if (!sesion) fail("Sesión de caja no encontrada.");
    if (sesion.estado !== "ABIERTA") fail("La sesión ya fue cerrada.");

    const resumen = await construirResumen(sesion.id, tx);
    const diferencia = round2(input.montoFinalReal - resumen.montoEsperadoEfectivo);
    const estado = diferencia === 0 ? "CUADRADA" : diferencia < 0 ? "FALTANTE" : "SOBRANTE";

    return tx.sesionCaja.update({
      where: { id: sesion.id },
      data: {
        montoFinalEsperado: resumen.montoEsperadoEfectivo,
        montoFinalReal: input.montoFinalReal,
        diferencia,
        fondoParaSiguiente: input.fondoParaSiguiente,
        estado,
        cierreAt: nowLocal(),
        observaciones: input.observaciones || sesion.observaciones,
        resumenJson: JSON.stringify(resumen),
      },
    });
  });
}

/**
 * Cierre de contingencia administrativa: permite a un administrador cerrar una caja
 * abandonada por un cajero anterior (ej: terminó su turno y olvidó cerrar).
 * Exige PIN de Administrador y deja registrado quién forzó el cierre y el motivo.
 */
export async function cierreForzado(input: {
  sesionId: number;
  montoFinalReal: number;
  fondoParaSiguiente: number;
  motivo: string;
  pinAdmin: string;
  cerradoPor: string;
}) {
  if (!input.motivo.trim()) fail("Indique el motivo del cierre forzado.");
  if (input.montoFinalReal < 0) fail("El monto físico contado no puede ser negativo.");
  if (input.fondoParaSiguiente < 0) fail("El fondo para el siguiente turno no puede ser negativo.");
  if (input.fondoParaSiguiente > input.montoFinalReal) {
    fail("El fondo para el siguiente turno no puede superar el efectivo contado.");
  }

  return prisma.$transaction(async (tx) => {
    const admin = await validarPinAdmin(input.pinAdmin, tx);
    const sesion = await tx.sesionCaja.findUnique({ where: { id: input.sesionId } });
    if (!sesion) fail("Sesión de caja no encontrada.");
    if (sesion.estado !== "ABIERTA") fail("La sesión ya fue cerrada.");

    const resumen = await construirResumen(sesion.id, tx);
    const diferencia = round2(input.montoFinalReal - resumen.montoEsperadoEfectivo);
    const estado = diferencia === 0 ? "CUADRADA" : diferencia < 0 ? "FALTANTE" : "SOBRANTE";

    const nota = `[CIERRE FORZADO - Admin: ${admin} | Operador: ${input.cerradoPor}]: ${input.motivo.trim()}`;
    const observacionesFinal = sesion.observaciones ? `${sesion.observaciones} | ${nota}` : nota;

    return tx.sesionCaja.update({
      where: { id: sesion.id },
      data: {
        montoFinalEsperado: resumen.montoEsperadoEfectivo,
        montoFinalReal: input.montoFinalReal,
        diferencia,
        fondoParaSiguiente: input.fondoParaSiguiente,
        estado,
        cierreAt: nowLocal(),
        observaciones: observacionesFinal,
        resumenJson: JSON.stringify(resumen),
      },
    });
  });
}

export async function registrarMovimiento(input: {
  tipo: "EGRESO" | "RETIRO_FONDOS" | "INGRESO_EXTRA";
  descripcion: string;
  monto: number;
  username: string;
  pinAdmin?: string | null;
}) {
  if (!(input.monto > 0)) fail("El monto debe ser mayor a cero.");
  if (!input.descripcion.trim()) fail("La descripción es obligatoria.");

  return prisma.$transaction(async (tx) => {
    const sesion = await requireSesionActiva(tx);
    const resumen = await construirResumen(sesion.id, tx);

    if (input.tipo !== "INGRESO_EXTRA") {
      if (input.monto > resumen.montoEsperadoEfectivo) {
        fail(`No hay suficiente efectivo en caja para este movimiento.`);
      }
    }

    const egresoSuperaTope =
      input.tipo === "EGRESO" &&
      (input.monto > UMBRAL_EGRESO_SIN_PIN ||
        round2(resumen.totalEgresos + input.monto) > UMBRAL_ACUMULADO_EGRESOS_SIN_PIN);

    let autorizadoPor: string | null = null;
    if (input.tipo === "RETIRO_FONDOS" || input.tipo === "INGRESO_EXTRA") {
      autorizadoPor = await validarPinAdmin(input.pinAdmin, tx);
    } else if (egresoSuperaTope) {
      if (!input.pinAdmin?.trim()) {
        const motivo =
          input.monto > UMBRAL_EGRESO_SIN_PIN
            ? `El egreso (S/ ${input.monto.toFixed(2)}) supera el tope individual de S/ ${UMBRAL_EGRESO_SIN_PIN.toFixed(2)}.`
            : `El acumulado de egresos del turno superará el tope de S/ ${UMBRAL_ACUMULADO_EGRESOS_SIN_PIN.toFixed(2)} (acumulado actual: S/ ${resumen.totalEgresos.toFixed(2)}).`;
        fail(`${motivo} Se requiere PIN de Administrador para autorizar.`);
      }
      autorizadoPor = await validarPinAdmin(input.pinAdmin, tx);
    } else if (input.pinAdmin?.trim()) {
      autorizadoPor = await validarPinAdmin(input.pinAdmin, tx);
    }

    const esIngresoExtra = input.tipo === "INGRESO_EXTRA";
    const tipoDb: "EGRESO" | "RETIRO_FONDOS" = input.tipo === "EGRESO" ? "EGRESO" : "RETIRO_FONDOS";
    const descFinal = esIngresoExtra ? `[INGRESO_EXTRA] ${input.descripcion.trim()}` : input.descripcion.trim();

    return tx.movimientoCaja.create({
      data: {
        empresaId: await empresaActual(),
        sesionId: sesion.id,
        tipo: tipoDb,
        descripcion: descFinal,
        monto: input.monto,
        username: input.username,
        autorizadoPor,
        fecha: nowLocal(),
      },
    });
  });
}

export async function ultimaSesionCerrada() {
  return prisma.sesionCaja.findFirst({
    where: { estado: { not: "ABIERTA" } },
    orderBy: { cierreAt: "desc" },
    select: { turno: true, cierreAt: true, fondoParaSiguiente: true, username: true },
  });
}

export function esProductoMembresia(nombre: string | null | undefined) {
  return !!nombre?.startsWith(PRODUCTO_MEMBRESIA);
}
