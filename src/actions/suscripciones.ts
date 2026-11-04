"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { fail, run } from "@/lib/action";
import { num } from "@/lib/serialize";
import { validarComprobante } from "@/lib/sunat";
import { METODOS_PAGO, TIPOS_COMPROBANTE, type TipoComprobanteT } from "@/lib/constants";
import { addDays, formatDate, parseISODate, toISODate, today } from "@/lib/dates";
import {
  cobrarCuota as cobrarCuotaService,
  congelar,
  crearSuscripcion,
  descongelar,
  setActivo,
} from "@/server/suscripciones";
import { ventaTicket } from "@/server/tickets";
import type { TicketData } from "@/components/app/ticket";

const id = z.coerce.number().int().positive();
const txt = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

function revalidar(socioId?: number) {
  revalidatePath("/suscripciones");
  revalidatePath("/socios");
  if (socioId) revalidatePath(`/socios/${socioId}`);
}

/** Resuelve los datos del cliente del comprobante (con respaldo en los datos del socio). */
function clienteComprobante(
  tipo: TipoComprobanteT,
  socio: { nombreCompleto: string; dni: string; ruc: string | null; razonSocial: string | null },
  nombre: string | null,
  documento: string | null,
) {
  if (tipo === "FACTURA") {
    return { documento: documento ?? socio.ruc ?? "", nombre: nombre ?? socio.razonSocial ?? "" };
  }
  return { documento: documento ?? socio.dni, nombre: nombre ?? socio.nombreCompleto };
}

export type VigenciaSocio = {
  tienePlanVigente: boolean;
  planNombre: string | null;
  fechaFin: string | null;
  fechaFinLabel: string | null;
  siguienteInicio: string;
};

export async function obtenerVigenciaSocio(socioId: number): Promise<VigenciaSocio> {
  await requireUser("socios:ver");
  const hoy = today();
  const ultima = await prisma.suscripcion.findFirst({
    where: { socioId, activo: true, fechaFin: { gte: hoy } },
    orderBy: { fechaFin: "desc" },
    include: { membresia: { select: { nombre: true } } },
  });
  if (ultima) {
    const siguienteDia = addDays(ultima.fechaFin, 1);
    return {
      tienePlanVigente: true,
      planNombre: ultima.membresia.nombre,
      fechaFin: toISODate(ultima.fechaFin),
      fechaFinLabel: formatDate(ultima.fechaFin),
      siguienteInicio: toISODate(siguienteDia),
    };
  }
  return {
    tienePlanVigente: false,
    planNombre: null,
    fechaFin: null,
    fechaFinLabel: null,
    siguienteInicio: toISODate(hoy),
  };
}

// ───────────────────────────── Venta de plan ─────────────────────────────

const venderSchema = z.object({
  socioId: id,
  membresiaId: id,
  fechaInicio: txt
    .pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de inicio inválida").nullable())
    .refine(
      (val) => {
        if (!val) return true;
        const d = parseISODate(val);
        if (!d || isNaN(d.getTime())) return false;
        return d >= today();
      },
      { message: "La fecha de inicio no puede ser anterior a la fecha de hoy." },
    )
    .refine(
      (val) => {
        if (!val) return true;
        const d = parseISODate(val);
        if (!d) return false;
        return d <= addDays(today(), 365);
      },
      { message: "La fecha de inicio no puede ser mayor a 1 año en el futuro." },
    ),
  pagoTotal: z.boolean(),
  metodoPago: z.enum(METODOS_PAGO, { message: "Selecciona el método de pago" }),
  tipoComprobante: z.enum(TIPOS_COMPROBANTE, { message: "Selecciona el tipo de comprobante" }),
  clienteNombre: txt,
  clienteDocumento: txt,
});

export type VenderPlanInput = z.input<typeof venderSchema>;

export async function venderPlan(input: VenderPlanInput) {
  return run(async (): Promise<{ suscripcionId: number; ticket: TicketData | null }> => {
    const user = await requireUser("socios:crear");
    const d = venderSchema.parse(input);

    const [socio, plan] = await Promise.all([
      prisma.socio.findUnique({ where: { id: d.socioId } }),
      prisma.membresia.findUnique({ where: { id: d.membresiaId } }),
    ]);
    if (!socio) fail("Socio no encontrado.");
    if (!plan) fail("Plan no encontrado.");
    if (plan.estado !== "DISPONIBLE") fail("El plan seleccionado está archivado y no se puede vender.");

    const fraccionable = plan.precioCuota != null && (plan.frecuenciaCobroDias ?? 0) > 0;
    const pagoTotal = d.pagoTotal || !fraccionable;
    const monto = pagoTotal ? num(plan.precio) : num(plan.precioCuota);

    const cliente = clienteComprobante(d.tipoComprobante, socio, d.clienteNombre, d.clienteDocumento);
    if (d.tipoComprobante !== "NOTA_VENTA") {
      const err = validarComprobante(d.tipoComprobante, cliente.documento, cliente.nombre, monto);
      if (err) fail(err);
    }

    const { suscripcion, ventaId } = await crearSuscripcion({
      socioId: socio.id,
      membresiaId: plan.id,
      fechaInicio: d.fechaInicio,
      pagoTotal,
      metodoPago: d.metodoPago,
      tipoComprobante: d.tipoComprobante,
      clienteNombre: cliente.nombre || null,
      clienteDocumento: cliente.documento || null,
      username: user.username,
    });

    revalidar(socio.id);
    return { suscripcionId: suscripcion.id, ticket: ventaId ? await ventaTicket(ventaId) : null };
  });
}

// ───────────────────────────── Cobro de cuota ─────────────────────────────

const cobrarSchema = z.object({
  suscripcionId: id,
  metodoPago: z.enum(METODOS_PAGO, { message: "Selecciona el método de pago" }),
  tipoComprobante: z.enum(TIPOS_COMPROBANTE, { message: "Selecciona el tipo de comprobante" }),
  clienteNombre: txt,
  clienteDocumento: txt,
  comentario: txt,
});

export type CobrarCuotaInput = z.input<typeof cobrarSchema>;

export async function cobrarCuota(input: CobrarCuotaInput) {
  return run(async (): Promise<{ ticket: TicketData | null }> => {
    const user = await requireUser("socios:crear");
    const d = cobrarSchema.parse(input);

    const sus = await prisma.suscripcion.findUnique({
      where: { id: d.suscripcionId },
      include: { socio: true, membresia: true },
    });
    if (!sus) fail("Suscripción no encontrada.");
    if (!sus.activo) fail("La suscripción está anulada.");

    const m = sus.membresia;
    const monto = m.precioCuota != null && (m.frecuenciaCobroDias ?? 0) > 0 ? num(m.precioCuota) : num(m.precio);
    const cliente = clienteComprobante(d.tipoComprobante, sus.socio, d.clienteNombre, d.clienteDocumento);
    if (d.tipoComprobante !== "NOTA_VENTA") {
      const err = validarComprobante(d.tipoComprobante, cliente.documento, cliente.nombre, monto);
      if (err) fail(err);
    }

    const pago = await cobrarCuotaService({
      suscripcionId: sus.id,
      metodoPago: d.metodoPago,
      tipoComprobante: d.tipoComprobante,
      clienteNombre: cliente.nombre || null,
      clienteDocumento: cliente.documento || null,
      comentario: d.comentario ?? "Cobro de cuota",
      username: user.username,
    });

    revalidar(sus.socioId);
    return { ticket: pago.ventaId ? await ventaTicket(pago.ventaId) : null };
  });
}

// ───────────────────────────── Congelamiento ─────────────────────────────

const congelarSchema = z.object({
  suscripcionId: id,
  dias: z.coerce.number().int("Los días deben ser un número entero").min(1, "Mínimo 1 día").max(180, "Máximo 180 días"),
  motivo: z.string().trim().min(3, "Indica el motivo del congelamiento").max(255),
  fechaInicio: txt,
});

export async function congelarSuscripcion(input: z.input<typeof congelarSchema>) {
  return run(async () => {
    await requireUser("socios:editar");
    const d = congelarSchema.parse(input);
    const c = await congelar(d);
    const sus = await prisma.suscripcion.findUnique({ where: { id: c.suscripcionId }, select: { socioId: true } });
    revalidar(sus?.socioId);
  });
}

export async function descongelarSuscripcion(suscripcionId: number) {
  return run(async () => {
    await requireUser("socios:editar");
    const sus = await descongelar(id.parse(suscripcionId));
    revalidar(sus.socioId);
  });
}

// ───────────────────────────── Anular / restaurar ─────────────────────────────

export async function anularSuscripcion(suscripcionId: number) {
  return run(async () => {
    await requireUser("socios:eliminar");
    const sid = id.parse(suscripcionId);
    const sus = await prisma.suscripcion.findUnique({ where: { id: sid }, select: { activo: true } });
    if (!sus) fail("Suscripción no encontrada.");
    if (!sus.activo) fail("La suscripción ya está anulada.");
    const upd = await setActivo(sid, false);
    revalidar(upd.socioId);
  });
}

export async function restaurarSuscripcion(suscripcionId: number) {
  return run(async () => {
    await requireUser("socios:editar");
    const sid = id.parse(suscripcionId);
    const sus = await prisma.suscripcion.findUnique({ where: { id: sid }, select: { activo: true } });
    if (!sus) fail("Suscripción no encontrada.");
    if (sus.activo) fail("La suscripción ya está activa.");
    const upd = await setActivo(sid, true);
    revalidar(upd.socioId);
  });
}
