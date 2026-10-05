import "server-only";
import { z } from "zod";
import { prismaBase } from "@/lib/prisma";
import { fail } from "@/lib/action";
import { addDays, parseISODate, toISODate, today } from "@/lib/dates";
import { num } from "@/lib/serialize";
import { round2 } from "@/lib/utils";
import type { Prisma } from "@/generated/prisma/client";

/**
 * Cobranza de la plataforma: lo que PUKIO cobra a cada gimnasio.
 * - Suscripción (1:1 por empresa): mensualidad pactada, día de cobro y días de crédito.
 * - Cobros: mensualidades (una por empresa y periodo) e implementación / servicios.
 * - Pagos: parciales o totales; anular conserva el registro.
 * - Eventos: trazabilidad de cada cobro (quién y cuándo).
 */

export const IGV = 0.18;

/**
 * Marca de tiempo real (UTC) para las tablas de la plataforma: solo las lee el panel central,
 * que las muestra en la hora del navegador (a diferencia de las tablas del gimnasio, que guardan
 * la hora de Lima "naive", ver lib/dates.ts).
 */
export const ahoraUtc = () => new Date();

type Tx = Prisma.TransactionClient;

const usuarioCorto = (u: string) => u.slice(0, 100);

/** Subtotal → { subtotal, igv, total } redondeado a céntimos. */
export function montos(subtotal: number, aplicaIgv: boolean) {
  const s = round2(subtotal);
  const igv = aplicaIgv ? round2(s * IGV) : 0;
  return { subtotal: s, igv, total: round2(s + igv) };
}

/** Primer día del mes de una fecha (medianoche UTC). */
export function inicioDeMes(d: Date) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

const sumarMeses = (d: Date, n: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const nombrePeriodo = (periodo: Date) => `${MESES[periodo.getUTCMonth()]} ${periodo.getUTCFullYear()}`;

/** Fecha de emisión de la mensualidad de un periodo según el día de cobro (1-28). */
const fechaCobro = (periodo: Date, dia: number) =>
  new Date(Date.UTC(periodo.getUTCFullYear(), periodo.getUTCMonth(), Math.min(Math.max(dia, 1), 28)));

async function evento(tx: Tx, cobroId: number, tipo: string, detalle: string, usuario: string) {
  await tx.cobroEvento.create({
    data: { cobroId, tipo, detalle: detalle.slice(0, 255), usuario: usuarioCorto(usuario), fecha: ahoraUtc() },
  });
}

// ───────────────────────────── Suscripción por empresa ─────────────────────────────

const suscripcionSchema = z.object({
  precioMensual: z.number().min(0, "El precio no puede ser negativo").max(100000),
  aplicaIgv: z.boolean(),
  diaCobro: z.number().int().min(1, "Día entre 1 y 28").max(28, "Día entre 1 y 28"),
  diasCredito: z.number().int().min(0).max(60, "Máximo 60 días de crédito"),
  fechaInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de inicio inválida"),
  activo: z.boolean(),
  notas: z
    .string()
    .trim()
    .max(255)
    .nullish()
    .transform((v) => v || null),
});

function suscripcionDto(s: {
  precioMensual: Prisma.Decimal;
  aplicaIgv: boolean;
  diaCobro: number;
  diasCredito: number;
  fechaInicio: Date;
  activo: boolean;
  notas: string | null;
  fechaModificacion: Date | null;
}) {
  const m = montos(num(s.precioMensual), s.aplicaIgv);
  return { ...s, precioMensual: m.subtotal, totalMensual: m.total, fechaInicio: toISODate(s.fechaInicio) };
}

/** Suscripción de la empresa, o una sugerencia con el precio de su plan si aún no tiene. */
export async function obtenerSuscripcion(empresaId: number) {
  const e = await prismaBase.empresa.findUnique({
    where: { id: empresaId },
    select: { suscripcion: true, plan: { select: { nombre: true, precioMensual: true } } },
  });
  if (!e) fail("Empresa no encontrada.");
  if (e.suscripcion) return { configurada: true, plan: e.plan.nombre, ...suscripcionDto(e.suscripcion) };
  const sugerida = montos(num(e.plan.precioMensual), true);
  return {
    configurada: false,
    plan: e.plan.nombre,
    precioMensual: sugerida.subtotal,
    totalMensual: sugerida.total,
    aplicaIgv: true,
    diaCobro: 1,
    diasCredito: 5,
    fechaInicio: toISODate(inicioDeMes(today())),
    activo: false,
    notas: null,
    fechaModificacion: null,
  };
}

export async function guardarSuscripcion(empresaId: number, input: unknown, usuario: string) {
  const d = suscripcionSchema.parse(input);
  if (!(await prismaBase.empresa.findUnique({ where: { id: empresaId }, select: { id: true } }))) fail("Empresa no encontrada.");
  const data = {
    precioMensual: round2(d.precioMensual),
    aplicaIgv: d.aplicaIgv,
    diaCobro: d.diaCobro,
    diasCredito: d.diasCredito,
    fechaInicio: inicioDeMes(parseISODate(d.fechaInicio)!),
    activo: d.activo,
    notas: d.notas,
    fechaModificacion: ahoraUtc(),
  };
  await prismaBase.empresaSuscripcion.upsert({ where: { empresaId }, update: data, create: { empresaId, ...data } });
  // Si queda activa, emite la mensualidad del mes actual si corresponde
  if (d.activo) await generarMensualidades(inicioDeMes(today()), usuario, empresaId);
  return obtenerSuscripcion(empresaId);
}

// ───────────────────────────── Generación de mensualidades ─────────────────────────────

/**
 * Emite la mensualidad de un periodo para una empresa con suscripción (idempotente: si ya existe
 * no hace nada). `emision` permite cobrarla antes (ej. 1ra mensualidad junto al pago inicial).
 * Devuelve true si la creó.
 */
export async function emitirMensualidad(
  empresaId: number,
  periodo: Date,
  usuario: string,
  opciones: { emision?: Date; cotizacionId?: number } = {},
) {
  const s = await prismaBase.empresaSuscripcion.findUnique({
    where: { empresaId },
    include: { empresa: { select: { plan: { select: { nombre: true } } } } },
  });
  if (!s) return false;
  const existe = await prismaBase.cobroPlataforma.findUnique({
    where: { empresaId_concepto_periodo: { empresaId, concepto: "MENSUALIDAD", periodo } },
    select: { id: true },
  });
  if (existe) return false;
  const m = montos(num(s.precioMensual), s.aplicaIgv);
  const emision = opciones.emision ?? fechaCobro(periodo, s.diaCobro);
  try {
    await prismaBase.$transaction(async (tx) => {
      const c = await tx.cobroPlataforma.create({
        data: {
          empresaId,
          concepto: "MENSUALIDAD",
          periodo,
          descripcion: `Mensualidad Gym Manager – Plan ${s.empresa.plan.nombre} – ${nombrePeriodo(periodo)}`,
          ...m,
          fechaEmision: emision,
          fechaVencimiento: addDays(emision, s.diasCredito),
          cotizacionId: opciones.cotizacionId ?? null,
          creadoPor: usuarioCorto(usuario),
        },
      });
      await evento(tx, c.id, "CREADO", `Mensualidad de ${nombrePeriodo(periodo)} emitida por S/ ${m.total.toFixed(2)}`, usuario);
    });
    return true;
  } catch (e) {
    // Otra petición la creó a la vez: la restricción única evita duplicados
    if ((e as { code?: string }).code === "P2002") return false;
    throw e;
  }
}

/**
 * Emite la mensualidad del periodo a cada suscripción activa que ya haya comenzado
 * (solo empresas activas). Devuelve cuántas se crearon.
 */
export async function generarMensualidades(periodo: Date, usuario: string, empresaId?: number) {
  const suscripciones = await prismaBase.empresaSuscripcion.findMany({
    where: {
      activo: true,
      fechaInicio: { lte: periodo },
      empresa: { activo: true },
      ...(empresaId ? { empresaId } : {}),
    },
    select: { empresaId: true },
  });
  let creados = 0;
  for (const s of suscripciones) if (await emitirMensualidad(s.empresaId, periodo, usuario)) creados++;
  return creados;
}

// Generación "a demanda" del mes en curso al consultar la cobranza (sin cron externo)
let ultimaGeneracion = 0;
export async function asegurarMesActual() {
  if (Date.now() - ultimaGeneracion < 10 * 60_000) return;
  ultimaGeneracion = Date.now();
  try {
    await generarMensualidades(inicioDeMes(today()), "sistema");
  } catch (e) {
    ultimaGeneracion = 0;
    console.error("[cobranza] no se pudieron generar las mensualidades del mes", e);
  }
}

// ───────────────────────────── Cobros ─────────────────────────────

const INCLUDE_COBRO = {
  empresa: { select: { id: true, nombre: true, slug: true } },
  pagos: { select: { monto: true, anulado: true } },
} as const;

type CobroConPagos = Prisma.CobroPlataformaGetPayload<{ include: typeof INCLUDE_COBRO }>;

/** Cobro con pagado, saldo y estado efectivo (VENCIDO si está pendiente y pasó su fecha). */
function cobroDto(c: CobroConPagos, hoy = today()) {
  const total = num(c.total);
  const pagado = round2(c.pagos.filter((p) => !p.anulado).reduce((s, p) => s + num(p.monto), 0));
  const vencido = c.estado === "PENDIENTE" && c.fechaVencimiento < hoy;
  return {
    id: c.id,
    empresa: c.empresa,
    concepto: c.concepto,
    periodo: c.periodo ? toISODate(c.periodo) : null,
    descripcion: c.descripcion,
    subtotal: num(c.subtotal),
    igv: num(c.igv),
    total,
    pagado,
    saldo: c.estado === "ANULADO" ? 0 : round2(Math.max(0, total - pagado)),
    fechaEmision: toISODate(c.fechaEmision),
    fechaVencimiento: toISODate(c.fechaVencimiento),
    estado: c.estado,
    /** PENDIENTE | VENCIDO | PAGADO | ANULADO */
    situacion: vencido ? ("VENCIDO" as const) : c.estado,
    diasVencido: vencido ? Math.round((hoy.getTime() - c.fechaVencimiento.getTime()) / 86_400_000) : 0,
    cotizacionId: c.cotizacionId,
    creadoPor: c.creadoPor,
  };
}

const filtrosSchema = z.object({
  estado: z.enum(["PENDIENTE", "VENCIDO", "PAGADO", "ANULADO", "TODOS"]).catch("TODOS"),
  empresaId: z.coerce.number().int().positive().optional().catch(undefined),
  concepto: z.enum(["MENSUALIDAD", "IMPLEMENTACION", "SERVICIO", "OTRO"]).optional().catch(undefined),
  /** YYYY-MM: cobros emitidos ese mes */
  mes: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional()
    .catch(undefined),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

const POR_PAGINA = 25;

export async function listarCobros(url: URL) {
  await asegurarMesActual();
  const f = filtrosSchema.parse(Object.fromEntries(url.searchParams));
  const hoy = today();
  const where: Prisma.CobroPlataformaWhereInput = {
    ...(f.empresaId ? { empresaId: f.empresaId } : {}),
    ...(f.concepto ? { concepto: f.concepto } : {}),
    ...(f.q
      ? {
          OR: [
            { descripcion: { contains: f.q, mode: "insensitive" } },
            { empresa: { nombre: { contains: f.q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  if (f.mes) {
    const inicio = parseISODate(`${f.mes}-01`)!;
    where.fechaEmision = { gte: inicio, lt: sumarMeses(inicio, 1) };
  }
  if (f.estado === "VENCIDO") Object.assign(where, { estado: "PENDIENTE", fechaVencimiento: { lt: hoy } });
  else if (f.estado === "PENDIENTE") Object.assign(where, { estado: "PENDIENTE", fechaVencimiento: { gte: hoy } });
  else if (f.estado !== "TODOS") where.estado = f.estado;

  const [total, cobros] = await Promise.all([
    prismaBase.cobroPlataforma.count({ where }),
    prismaBase.cobroPlataforma.findMany({
      where,
      include: INCLUDE_COBRO,
      orderBy: [{ fechaVencimiento: "desc" }, { id: "desc" }],
      skip: (f.page - 1) * POR_PAGINA,
      take: POR_PAGINA,
    }),
  ]);
  return {
    data: cobros.map((c) => cobroDto(c, hoy)),
    pagination: { total, page: f.page, pageSize: POR_PAGINA, pages: Math.max(1, Math.ceil(total / POR_PAGINA)) },
  };
}

/** Cobro con sus pagos y su historial completo. */
export async function detalleCobro(id: number) {
  const c = await prismaBase.cobroPlataforma.findUnique({
    where: { id },
    include: {
      ...INCLUDE_COBRO,
      pagos: { orderBy: { fecha: "asc" } },
      eventos: { orderBy: { fecha: "desc" } },
      cotizacion: { select: { id: true, numero: true } },
    },
  });
  if (!c) fail("Cobro no encontrado.");
  return {
    ...cobroDto(c),
    cotizacion: c.cotizacion,
    pagos: c.pagos.map((p) => ({ ...p, fecha: toISODate(p.fecha), monto: num(p.monto) })),
    eventos: c.eventos,
  };
}

const cobroManualSchema = z.object({
  empresaId: z.number().int().positive(),
  concepto: z.enum(["IMPLEMENTACION", "SERVICIO", "OTRO", "MENSUALIDAD"]),
  descripcion: z.string().trim().min(3, "Describe el cobro").max(255),
  subtotal: z.number().positive("El monto debe ser mayor a cero").max(1_000_000),
  aplicaIgv: z.boolean(),
  fechaEmision: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fechaVencimiento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** YYYY-MM, solo para mensualidades */
  periodo: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
});

export async function crearCobro(input: unknown, usuario: string) {
  const d = cobroManualSchema.parse(input);
  const emision = parseISODate(d.fechaEmision)!;
  const vence = parseISODate(d.fechaVencimiento)!;
  if (vence < emision) fail("El vencimiento no puede ser anterior a la emisión.");
  if (d.concepto === "MENSUALIDAD" && !d.periodo) fail("Indica el mes de la mensualidad.");
  if (!(await prismaBase.empresa.findUnique({ where: { id: d.empresaId }, select: { id: true } }))) fail("Empresa no encontrada.");
  const periodo = d.concepto === "MENSUALIDAD" ? parseISODate(`${d.periodo}-01`) : null;
  if (periodo) {
    const existe = await prismaBase.cobroPlataforma.findUnique({
      where: { empresaId_concepto_periodo: { empresaId: d.empresaId, concepto: "MENSUALIDAD", periodo } },
    });
    if (existe) fail(`Ya existe la mensualidad de ${nombrePeriodo(periodo)} para esta empresa (cobro #${existe.id}).`);
  }
  const m = montos(d.subtotal, d.aplicaIgv);
  const id = await prismaBase.$transaction(async (tx) => {
    const c = await tx.cobroPlataforma.create({
      data: {
        empresaId: d.empresaId,
        concepto: d.concepto,
        periodo,
        descripcion: d.descripcion,
        ...m,
        fechaEmision: emision,
        fechaVencimiento: vence,
        creadoPor: usuarioCorto(usuario),
      },
    });
    await evento(tx, c.id, "CREADO", `Cobro emitido manualmente por S/ ${m.total.toFixed(2)}`, usuario);
    return c.id;
  });
  return detalleCobro(id);
}

const actualizarCobroSchema = z.object({
  /** Anula el cobro (exige motivo y que no tenga pagos vigentes) */
  anular: z.boolean().optional(),
  motivo: z.string().trim().max(200).optional(),
  fechaVencimiento: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export async function actualizarCobro(id: number, input: unknown, usuario: string) {
  const d = actualizarCobroSchema.parse(input);
  const c = await prismaBase.cobroPlataforma.findUnique({ where: { id }, include: { pagos: { where: { anulado: false } } } });
  if (!c) fail("Cobro no encontrado.");
  if (c.estado === "ANULADO") fail("El cobro ya está anulado.");
  await prismaBase.$transaction(async (tx) => {
    if (d.fechaVencimiento) {
      const nueva = parseISODate(d.fechaVencimiento)!;
      if (nueva < c.fechaEmision) fail("El vencimiento no puede ser anterior a la emisión.");
      await tx.cobroPlataforma.update({ where: { id }, data: { fechaVencimiento: nueva } });
      await evento(
        tx,
        id,
        "VENCIMIENTO",
        `Vencimiento cambiado de ${toISODate(c.fechaVencimiento)} a ${d.fechaVencimiento}${d.motivo ? `: ${d.motivo}` : ""}`,
        usuario,
      );
    }
    if (d.anular) {
      if (!d.motivo) fail("Indica el motivo de la anulación.");
      if (c.pagos.length) fail("Anula primero los pagos registrados de este cobro.");
      await tx.cobroPlataforma.update({ where: { id }, data: { estado: "ANULADO" } });
      await evento(tx, id, "ANULADO", `Cobro anulado: ${d.motivo}`, usuario);
    }
  });
  return detalleCobro(id);
}

// ───────────────────────────── Pagos ─────────────────────────────

const pagoSchema = z.object({
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida"),
  monto: z.number().positive("El monto debe ser mayor a cero").max(1_000_000),
  metodo: z.enum(["TRANSFERENCIA", "YAPE", "PLIN", "EFECTIVO", "TARJETA", "OTRO"]),
  referencia: z
    .string()
    .trim()
    .max(100)
    .nullish()
    .transform((v) => v || null),
  notas: z
    .string()
    .trim()
    .max(255)
    .nullish()
    .transform((v) => v || null),
});

/** Recalcula el estado del cobro según sus pagos vigentes (dentro de la transacción). */
async function recalcularEstado(tx: Tx, cobroId: number) {
  const c = await tx.cobroPlataforma.findUniqueOrThrow({ where: { id: cobroId }, include: { pagos: { where: { anulado: false } } } });
  if (c.estado === "ANULADO") return c.estado;
  const pagado = c.pagos.reduce((s, p) => s + num(p.monto), 0);
  const estado = pagado + 0.005 >= num(c.total) ? "PAGADO" : "PENDIENTE";
  if (estado !== c.estado) await tx.cobroPlataforma.update({ where: { id: cobroId }, data: { estado } });
  return estado;
}

export async function registrarPago(cobroId: number, input: unknown, usuario: string) {
  const d = pagoSchema.parse(input);
  const detalle = await detalleCobro(cobroId);
  if (detalle.estado === "ANULADO") fail("No se puede registrar un pago en un cobro anulado.");
  if (detalle.saldo <= 0) fail("Este cobro ya está pagado.");
  const monto = round2(d.monto);
  if (monto > detalle.saldo + 0.005) fail(`El monto supera el saldo pendiente (S/ ${detalle.saldo.toFixed(2)}).`);
  const fecha = parseISODate(d.fecha)!;
  if (fecha > today()) fail("La fecha del pago no puede ser futura.");

  await prismaBase.$transaction(async (tx) => {
    await tx.pagoPlataforma.create({
      data: { cobroId, fecha, monto, metodo: d.metodo, referencia: d.referencia, notas: d.notas, registradoPor: usuarioCorto(usuario) },
    });
    const estado = await recalcularEstado(tx, cobroId);
    await evento(
      tx,
      cobroId,
      "PAGO",
      `Pago de S/ ${monto.toFixed(2)} por ${d.metodo.toLowerCase()}${d.referencia ? ` (op. ${d.referencia})` : ""}${estado === "PAGADO" ? " — cobro cancelado" : ""}`,
      usuario,
    );
  });
  return detalleCobro(cobroId);
}

export async function anularPago(cobroId: number, pagoId: number, input: unknown, usuario: string) {
  const { motivo } = z.object({ motivo: z.string().trim().min(3, "Indica el motivo").max(200) }).parse(input ?? {});
  const pago = await prismaBase.pagoPlataforma.findFirst({ where: { id: pagoId, cobroId } });
  if (!pago) fail("Pago no encontrado.");
  if (pago.anulado) fail("El pago ya está anulado.");
  await prismaBase.$transaction(async (tx) => {
    await tx.pagoPlataforma.update({ where: { id: pagoId }, data: { anulado: true } });
    await recalcularEstado(tx, cobroId);
    await evento(tx, cobroId, "PAGO_ANULADO", `Pago de S/ ${num(pago.monto).toFixed(2)} anulado: ${motivo}`, usuario);
  });
  return detalleCobro(cobroId);
}

// ───────────────────────────── Resumen (dashboard) ─────────────────────────────

export async function resumenCobranza() {
  await asegurarMesActual();
  const hoy = today();
  const mes = inicioDeMes(hoy);
  const hace12 = sumarMeses(mes, -11);
  const en30 = addDays(hoy, 30);

  const [pendientes, pagos12, suscripciones, empresasActivas, ultimosPagos, actividad] = await Promise.all([
    prismaBase.cobroPlataforma.findMany({ where: { estado: "PENDIENTE" }, include: INCLUDE_COBRO, orderBy: { fechaVencimiento: "asc" } }),
    prismaBase.pagoPlataforma.findMany({ where: { anulado: false, fecha: { gte: hace12 } }, select: { fecha: true, monto: true } }),
    prismaBase.empresaSuscripcion.findMany({
      where: { activo: true, empresa: { activo: true } },
      include: { empresa: { select: { id: true, nombre: true, slug: true, plan: { select: { nombre: true } } } } },
    }),
    prismaBase.empresa.findMany({ where: { activo: true }, select: { id: true, nombre: true, slug: true, suscripcion: { select: { activo: true } } } }),
    prismaBase.pagoPlataforma.findMany({
      where: { anulado: false },
      orderBy: [{ fecha: "desc" }, { id: "desc" }],
      take: 8,
      include: { cobro: { select: { id: true, descripcion: true, empresa: { select: { id: true, nombre: true } } } } },
    }),
    prismaBase.cobroEvento.findMany({
      orderBy: { fecha: "desc" },
      take: 12,
      include: { cobro: { select: { id: true, empresa: { select: { nombre: true } } } } },
    }),
  ]);

  const cobros = pendientes.map((c) => cobroDto(c, hoy));
  const vencidos = cobros.filter((c) => c.situacion === "VENCIDO");
  const porVencer = cobros.filter((c) => c.situacion === "PENDIENTE");

  // Ingresos por mes (12 meses), por fecha de pago
  const ingresosMensuales = Array.from({ length: 12 }, (_, i) => ({ mes: toISODate(sumarMeses(hace12, i)).slice(0, 7), total: 0 }));
  for (const p of pagos12) {
    const fila = ingresosMensuales.find((x) => x.mes === toISODate(p.fecha).slice(0, 7));
    if (fila) fila.total = round2(fila.total + num(p.monto));
  }
  const cobradoMes = ingresosMensuales.at(-1)!.total;
  const cobradoMesAnterior = ingresosMensuales.at(-2)!.total;

  // Próximas mensualidades estimadas (mes siguiente) de suscripciones activas
  const siguiente = sumarMeses(mes, 1);
  const proyectadas = suscripciones
    .filter((s) => s.fechaInicio <= siguiente)
    .map((s) => {
      const emision = fechaCobro(siguiente, s.diaCobro);
      return {
        empresa: { id: s.empresa.id, nombre: s.empresa.nombre, slug: s.empresa.slug },
        descripcion: `Mensualidad – Plan ${s.empresa.plan.nombre} – ${nombrePeriodo(siguiente)}`,
        fechaEmision: toISODate(emision),
        fechaVencimiento: toISODate(addDays(emision, s.diasCredito)),
        total: montos(num(s.precioMensual), s.aplicaIgv).total,
      };
    })
    .sort((a, b) => a.fechaEmision.localeCompare(b.fechaEmision));

  const suma = (xs: { saldo: number }[]) => round2(xs.reduce((s, c) => s + c.saldo, 0));
  return {
    totales: {
      cobradoMes,
      cobradoMesAnterior,
      /** Ingreso mensual recurrente (con IGV) de suscripciones activas */
      mrr: round2(suscripciones.reduce((s, x) => s + montos(num(x.precioMensual), x.aplicaIgv).total, 0)),
      suscripcionesActivas: suscripciones.length,
      porCobrar: suma(cobros),
      porCobrarCantidad: cobros.length,
      vencido: suma(vencidos),
      vencidoCantidad: vencidos.length,
      proximos30: suma(porVencer.filter((c) => parseISODate(c.fechaVencimiento)! <= en30)),
      cobradoAnio: round2(ingresosMensuales.filter((x) => x.mes.startsWith(String(hoy.getUTCFullYear()))).reduce((s, x) => s + x.total, 0)),
    },
    ingresosMensuales,
    vencidos: vencidos.sort((a, b) => b.diasVencido - a.diasVencido).slice(0, 10),
    proximos: porVencer.slice(0, 10),
    proyectadas,
    ultimosPagos: ultimosPagos.map((p) => ({
      id: p.id,
      fecha: toISODate(p.fecha),
      monto: num(p.monto),
      metodo: p.metodo,
      referencia: p.referencia,
      cobro: p.cobro,
    })),
    actividad: actividad.map((a) => ({ id: a.id, tipo: a.tipo, detalle: a.detalle, usuario: a.usuario, fecha: a.fecha, cobroId: a.cobro.id, empresa: a.cobro.empresa.nombre })),
    /** Empresas activas sin suscripción activa (no se les está cobrando) */
    sinSuscripcion: empresasActivas.filter((e) => !e.suscripcion?.activo).map(({ suscripcion: _s, ...e }) => e),
  };
}
