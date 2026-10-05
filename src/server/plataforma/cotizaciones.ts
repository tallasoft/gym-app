import "server-only";
import { z } from "zod";
import { prismaBase } from "@/lib/prisma";
import { fail } from "@/lib/action";
import { addDays, parseISODate, toISODate, today } from "@/lib/dates";
import { num } from "@/lib/serialize";
import { round2 } from "@/lib/utils";
import type { Prisma } from "@/generated/prisma/client";
import { ahoraUtc, emitirMensualidad, generarMensualidades, IGV, inicioDeMes, montos } from "@/server/plataforma/cobranza";

/**
 * Cotizaciones a gimnasios (mismo cálculo que el cotizador en Excel):
 * - Ítems MENSUAL (recurrentes) e ÚNICOS (implementación, capacitación, migración…).
 * - Descuentos % separados para lo mensual y lo único; IGV opcional (18 %).
 * - Cobro inicial = únicos + 1ra mensualidad (si se cobra al inicio).
 * - Total año 1 = inicial + 11 (o 12) mensualidades.
 * Al aceptarla: crea la suscripción de la empresa, el cobro de implementación y, si
 * corresponde, la primera mensualidad.
 */

const itemSchema = z.object({
  tipo: z.enum(["MENSUAL", "UNICO"]),
  descripcion: z.string().trim().min(2, "Describe el ítem").max(255),
  cantidad: z.number().int().min(1).max(1000),
  precioUnitario: z.number().min(0, "El precio no puede ser negativo").max(1_000_000),
});

const texto = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);

const cotizacionSchema = z.object({
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida"),
  validezDias: z.number().int().min(1).max(180),
  empresaId: z.number().int().positive().nullish(),
  clienteNombre: z.string().trim().min(2, "Ingresa el nombre del cliente").max(150),
  clienteDocumento: z
    .string()
    .trim()
    .regex(/^(\d{8}|\d{11})$/, "DNI (8) o RUC (11) dígitos")
    .nullish()
    .or(z.literal("").transform(() => null)),
  contacto: texto(150),
  telefono: texto(30),
  email: z.string().trim().email("Correo inválido").max(150).nullish().or(z.literal("").transform(() => null)),
  planId: z.number().int().positive().nullish(),
  aplicaIgv: z.boolean(),
  primeraMensualidadAlInicio: z.boolean(),
  descuentoMensualPct: z.number().min(0).max(100),
  descuentoUnicoPct: z.number().min(0).max(100),
  notas: texto(1000),
  items: z.array(itemSchema).min(1, "Agrega al menos un ítem").max(40),
});

type ItemCalc = { tipo: "MENSUAL" | "UNICO"; cantidad: number; precioUnitario: number };

/** Totales de una cotización (sin IGV, IGV y con IGV). */
export function totalesCotizacion(c: {
  items: ItemCalc[];
  aplicaIgv: boolean;
  primeraMensualidadAlInicio: boolean;
  descuentoMensualPct: number;
  descuentoUnicoPct: number;
}) {
  const bruto = (tipo: ItemCalc["tipo"]) => round2(c.items.filter((i) => i.tipo === tipo).reduce((s, i) => s + i.cantidad * i.precioUnitario, 0));
  const mensualBruto = bruto("MENSUAL");
  const unicoBruto = bruto("UNICO");
  const mensual = montos(mensualBruto * (1 - c.descuentoMensualPct / 100), c.aplicaIgv);
  const unico = montos(unicoBruto * (1 - c.descuentoUnicoPct / 100), c.aplicaIgv);
  const inicial = montos(unico.subtotal + (c.primeraMensualidadAlInicio ? mensual.subtotal : 0), c.aplicaIgv);
  const mesesRestantes = c.primeraMensualidadAlInicio ? 11 : 12;
  return {
    igvTasa: c.aplicaIgv ? IGV : 0,
    mensualBruto,
    unicoBruto,
    descuentoMensual: round2(mensualBruto - mensual.subtotal),
    descuentoUnico: round2(unicoBruto - unico.subtotal),
    mensual,
    unico,
    inicial,
    anio1: {
      subtotal: round2(inicial.subtotal + mensual.subtotal * mesesRestantes),
      total: round2(inicial.total + mensual.total * mesesRestantes),
    },
  };
}

const INCLUDE = {
  items: { orderBy: { orden: "asc" as const } },
  empresa: { select: { id: true, nombre: true, slug: true } },
  plan: { select: { id: true, codigo: true, nombre: true } },
  cobros: { select: { id: true, concepto: true, total: true, estado: true } },
};

type CotizacionCompleta = Prisma.CotizacionGetPayload<{ include: typeof INCLUDE }>;

function cotizacionDto(c: CotizacionCompleta) {
  const items = c.items.map((i) => ({ id: i.id, tipo: i.tipo, descripcion: i.descripcion, cantidad: i.cantidad, precioUnitario: num(i.precioUnitario) }));
  const base = {
    aplicaIgv: c.aplicaIgv,
    primeraMensualidadAlInicio: c.primeraMensualidadAlInicio,
    descuentoMensualPct: num(c.descuentoMensualPct),
    descuentoUnicoPct: num(c.descuentoUnicoPct),
  };
  const fecha = toISODate(c.fecha);
  const venceEl = toISODate(addDays(c.fecha, c.validezDias));
  return {
    id: c.id,
    numero: c.numero,
    fecha,
    validezDias: c.validezDias,
    venceEl,
    vencida: c.estado !== "ACEPTADA" && c.estado !== "RECHAZADA" && venceEl < toISODate(today()),
    empresa: c.empresa,
    clienteNombre: c.clienteNombre,
    clienteDocumento: c.clienteDocumento,
    contacto: c.contacto,
    telefono: c.telefono,
    email: c.email,
    plan: c.plan,
    ...base,
    estado: c.estado,
    notas: c.notas,
    creadoPor: c.creadoPor,
    fechaCreacion: c.fechaCreacion,
    fechaModificacion: c.fechaModificacion,
    items,
    cobros: c.cobros.map((x) => ({ ...x, total: num(x.total) })),
    totales: totalesCotizacion({ items, ...base }),
  };
}

/** Siguiente número correlativo del año: COT-2026-001. */
async function siguienteNumero(tx: Prisma.TransactionClient, fecha: Date) {
  const prefijo = `COT-${fecha.getUTCFullYear()}-`;
  const ultima = await tx.cotizacion.findFirst({ where: { numero: { startsWith: prefijo } }, orderBy: { numero: "desc" }, select: { numero: true } });
  const n = ultima ? Number(ultima.numero.slice(prefijo.length)) + 1 : 1;
  return `${prefijo}${String(n).padStart(3, "0")}`;
}

function datosDb(d: z.infer<typeof cotizacionSchema>) {
  return {
    fecha: parseISODate(d.fecha)!,
    validezDias: d.validezDias,
    empresaId: d.empresaId ?? null,
    clienteNombre: d.clienteNombre,
    clienteDocumento: d.clienteDocumento ?? null,
    contacto: d.contacto,
    telefono: d.telefono,
    email: d.email ?? null,
    planId: d.planId ?? null,
    aplicaIgv: d.aplicaIgv,
    primeraMensualidadAlInicio: d.primeraMensualidadAlInicio,
    descuentoMensualPct: d.descuentoMensualPct,
    descuentoUnicoPct: d.descuentoUnicoPct,
    notas: d.notas,
  };
}

const itemsDb = (items: z.infer<typeof itemSchema>[]) => items.map((i, orden) => ({ ...i, precioUnitario: round2(i.precioUnitario), orden }));

export async function listarCotizaciones(url: URL) {
  const estado = z.enum(["BORRADOR", "ENVIADA", "ACEPTADA", "RECHAZADA"]).optional().catch(undefined).parse(url.searchParams.get("estado") ?? undefined);
  const lista = await prismaBase.cotizacion.findMany({
    where: estado ? { estado } : {},
    include: INCLUDE,
    orderBy: [{ fecha: "desc" }, { id: "desc" }],
    take: 200,
  });
  return lista.map(cotizacionDto);
}

export async function detalleCotizacion(id: number) {
  const c = await prismaBase.cotizacion.findUnique({ where: { id }, include: INCLUDE });
  if (!c) fail("Cotización no encontrada.");
  return cotizacionDto(c);
}

export async function crearCotizacion(input: unknown, usuario: string) {
  const d = cotizacionSchema.parse(input);
  const datos = datosDb(d);
  const id = await prismaBase.$transaction(async (tx) => {
    const c = await tx.cotizacion.create({
      data: {
        ...datos,
        numero: await siguienteNumero(tx, datos.fecha),
        creadoPor: usuario.slice(0, 100),
        items: { create: itemsDb(d.items) },
      },
    });
    return c.id;
  });
  return detalleCotizacion(id);
}

/** Edita una cotización que aún no fue aceptada (reemplaza sus ítems). */
export async function actualizarCotizacion(id: number, input: unknown) {
  const body = (input ?? {}) as { estado?: unknown };
  const actual = await prismaBase.cotizacion.findUnique({ where: { id }, select: { estado: true } });
  if (!actual) fail("Cotización no encontrada.");
  if (actual.estado === "ACEPTADA") fail("La cotización ya fue aceptada: no se puede modificar.");

  // Solo cambio de estado (enviar / rechazar / volver a borrador)
  if (body.estado !== undefined && Object.keys(body).length === 1) {
    const estado = z.enum(["BORRADOR", "ENVIADA", "RECHAZADA"], { message: "Estado no válido" }).parse(body.estado);
    await prismaBase.cotizacion.update({ where: { id }, data: { estado, fechaModificacion: ahoraUtc() } });
    return detalleCotizacion(id);
  }

  const d = cotizacionSchema.parse(input);
  await prismaBase.$transaction(async (tx) => {
    await tx.cotizacionItem.deleteMany({ where: { cotizacionId: id } });
    await tx.cotizacion.update({
      where: { id },
      data: { ...datosDb(d), fechaModificacion: ahoraUtc(), items: { create: itemsDb(d.items) } },
    });
  });
  return detalleCotizacion(id);
}

export async function eliminarCotizacion(id: number) {
  const c = await prismaBase.cotizacion.findUnique({ where: { id }, select: { estado: true } });
  if (!c) fail("Cotización no encontrada.");
  if (c.estado === "ACEPTADA") fail("No se puede eliminar una cotización aceptada (tiene cobros asociados).");
  await prismaBase.cotizacion.delete({ where: { id } });
  return { id };
}

const aceptarSchema = z.object({
  empresaId: z.number({ message: "Elige la empresa (gimnasio)" }).int().positive(),
  diaCobro: z.number().int().min(1).max(28),
  diasCredito: z.number().int().min(0).max(60),
  /** Primer mes de la suscripción (YYYY-MM) */
  inicio: z.string().regex(/^\d{4}-\d{2}$/, "Mes de inicio inválido"),
  /** Cambiar la empresa al plan de la cotización */
  aplicarPlan: z.boolean().default(true),
});

/**
 * Acepta la cotización: la vincula a la empresa, configura su suscripción (mensualidad de la
 * cotización), emite el cobro de los pagos únicos y, si corresponde, la 1ra mensualidad.
 */
export async function aceptarCotizacion(id: number, input: unknown, usuario: string) {
  const d = aceptarSchema.parse(input);
  const c = await detalleCotizacion(id);
  if (c.estado === "ACEPTADA") fail("La cotización ya fue aceptada.");
  if (c.estado === "RECHAZADA") fail("La cotización fue rechazada. Pásala a borrador para aceptarla.");
  const empresa = await prismaBase.empresa.findUnique({ where: { id: d.empresaId }, select: { id: true, nombre: true } });
  if (!empresa) fail("Empresa no encontrada.");

  const inicio = inicioDeMes(parseISODate(`${d.inicio}-01`)!);
  const hoy = today();
  const t = c.totales;

  await prismaBase.$transaction(async (tx) => {
    await tx.cotizacion.update({ where: { id }, data: { estado: "ACEPTADA", empresaId: empresa.id, fechaModificacion: ahoraUtc() } });
    if (d.aplicarPlan && c.plan) await tx.empresa.update({ where: { id: empresa.id }, data: { planId: c.plan.id } });

    const suscripcion = {
      precioMensual: t.mensual.subtotal,
      aplicaIgv: c.aplicaIgv,
      diaCobro: d.diaCobro,
      diasCredito: d.diasCredito,
      fechaInicio: inicio,
      activo: true,
      notas: `Según cotización ${c.numero}`,
      fechaModificacion: ahoraUtc(),
    };
    await tx.empresaSuscripcion.upsert({ where: { empresaId: empresa.id }, update: suscripcion, create: { empresaId: empresa.id, ...suscripcion } });

    if (t.unico.subtotal > 0) {
      const unicos = c.items.filter((i) => i.tipo === "UNICO").map((i) => i.descripcion);
      const cobro = await tx.cobroPlataforma.create({
        data: {
          empresaId: empresa.id,
          concepto: "IMPLEMENTACION",
          descripcion: `${unicos.join(" + ")} (${c.numero})`.slice(0, 255),
          ...t.unico,
          fechaEmision: hoy,
          fechaVencimiento: addDays(hoy, d.diasCredito),
          cotizacionId: id,
          creadoPor: usuario.slice(0, 100),
        },
      });
      await tx.cobroEvento.create({
        data: {
          cobroId: cobro.id,
          tipo: "CREADO",
          detalle: `Pago inicial de la cotización ${c.numero} por S/ ${t.unico.total.toFixed(2)}`,
          usuario: usuario.slice(0, 100),
          fecha: ahoraUtc(),
        },
      });
    }
  });

  // 1ra mensualidad junto con el pago inicial (emitida hoy); luego, la del mes en curso si ya empezó
  if (c.primeraMensualidadAlInicio) await emitirMensualidad(empresa.id, inicio, usuario, { emision: hoy, cotizacionId: id });
  await generarMensualidades(inicioDeMes(hoy), usuario, empresa.id);
  return detalleCotizacion(id);
}
