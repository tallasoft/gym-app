"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { fail, run } from "@/lib/action";
import { num, plain } from "@/lib/serialize";
import { round2 } from "@/lib/utils";
import { abrirSesion, cerrarSesion, cierreForzado, getSesionActiva, registrarMovimiento, type ResumenCaja } from "@/server/caja";

const txt = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));
const monto = (msg: string) => z.coerce.number({ message: msg }).min(0, msg).max(9999999, "Monto demasiado alto");

function revalidar() {
  revalidatePath("/caja");
  revalidatePath("/pos");
  revalidatePath("/", "layout");
}

const abrirSchema = z.object({
  turno: z.string().trim().min(1, "Selecciona el turno").max(50),
  montoInicial: monto("El monto inicial no puede ser negativo"),
  observaciones: txt.pipe(z.string().max(500).nullable()),
  pin: z.string().trim().optional().nullable(),
  cajaFisicaId: z.coerce.number().int().positive().optional(),
});

export async function abrirCaja(input: z.input<typeof abrirSchema>) {
  return run(async () => {
    const user = await requireUser("caja:operar");
    const d = abrirSchema.parse(input);
    await abrirSesion({
      username: user.username,
      turno: d.turno,
      montoInicial: round2(d.montoInicial),
      observaciones: d.observaciones,
      pinAdmin: d.pin,
      cajaFisicaId: d.cajaFisicaId,
    });
    revalidar();
  });
}

const cerrarSchema = z.object({
  montoFinalReal: monto("El efectivo contado no puede ser negativo"),
  fondoParaSiguiente: monto("El fondo para el siguiente turno no puede ser negativo"),
  observaciones: txt.pipe(z.string().max(500).nullable()),
});

export type CierreResultado = {
  id: number;
  turno: string;
  montoFinalEsperado: number;
  montoFinalReal: number;
  diferencia: number;
  fondoParaSiguiente: number;
  estado: "CUADRADA" | "FALTANTE" | "SOBRANTE" | "ABIERTA";
};

export async function cerrarCaja(input: z.input<typeof cerrarSchema>) {
  return run(async (): Promise<CierreResultado> => {
    await requireUser("caja:operar");
    const d = cerrarSchema.parse(input);
    const sesion = await getSesionActiva();
    if (!sesion) fail("No hay una sesión de caja abierta.");
    const s = await cerrarSesion({
      sesionId: sesion.id,
      montoFinalReal: round2(d.montoFinalReal),
      fondoParaSiguiente: round2(d.fondoParaSiguiente),
      observaciones: d.observaciones,
    });
    revalidar();
    return {
      id: s.id,
      turno: s.turno,
      montoFinalEsperado: num(s.montoFinalEsperado),
      montoFinalReal: num(s.montoFinalReal),
      diferencia: num(s.diferencia),
      fondoParaSiguiente: num(s.fondoParaSiguiente),
      estado: s.estado,
    };
  });
}

const forzarCierreSchema = z.object({
  montoFinalReal: monto("El efectivo contado no puede ser negativo"),
  fondoParaSiguiente: monto("El fondo para el siguiente turno no puede ser negativo"),
  motivo: z.string().trim().min(5, "Indica el motivo del cierre forzado"),
  pin: z.string().trim().min(4, "Ingresa el PIN de administrador"),
});

export async function forzarCierreCaja(input: z.input<typeof forzarCierreSchema>) {
  return run(async (): Promise<CierreResultado> => {
    const user = await requireUser("caja:operar");
    const d = forzarCierreSchema.parse(input);
    const sesion = await getSesionActiva();
    if (!sesion) fail("No hay una sesión de caja abierta.");
    const s = await cierreForzado({
      sesionId: sesion.id,
      montoFinalReal: round2(d.montoFinalReal),
      fondoParaSiguiente: round2(d.fondoParaSiguiente),
      motivo: d.motivo,
      pinAdmin: d.pin,
      cerradoPor: user.username,
    });
    revalidar();
    return {
      id: s.id,
      turno: s.turno,
      montoFinalEsperado: num(s.montoFinalEsperado),
      montoFinalReal: num(s.montoFinalReal),
      diferencia: num(s.diferencia),
      fondoParaSiguiente: num(s.fondoParaSiguiente),
      estado: s.estado,
    };
  });
}

const movSchema = z.object({
  descripcion: z.string().trim().min(3, "Describe el movimiento").max(255),
  monto: z.coerce.number({ message: "Monto inválido" }).positive("El monto debe ser mayor a cero"),
});

const egresoSchema = movSchema.extend({ pin: z.string().trim().optional().nullable() });

export async function registrarEgreso(input: z.input<typeof egresoSchema>) {
  return run(async () => {
    const user = await requireUser("caja:operar");
    const d = egresoSchema.parse(input);
    await registrarMovimiento({
      tipo: "EGRESO",
      descripcion: d.descripcion,
      monto: round2(d.monto),
      username: user.username,
      pinAdmin: d.pin,
    });
    revalidar();
  });
}

const retiroSchema = movSchema.extend({ pin: z.string().trim().min(4, "Ingresa el PIN de administrador") });

export async function retirarFondos(input: z.input<typeof retiroSchema>) {
  return run(async () => {
    const user = await requireUser("caja:operar");
    const d = retiroSchema.parse(input);
    await registrarMovimiento({
      tipo: "RETIRO_FONDOS",
      descripcion: d.descripcion,
      monto: round2(d.monto),
      username: user.username,
      pinAdmin: d.pin,
    });
    revalidar();
  });
}

const ingresoExtraSchema = movSchema.extend({ pin: z.string().trim().min(4, "Ingresa el PIN de administrador") });

export async function registrarIngresoExtra(input: z.input<typeof ingresoExtraSchema>) {
  return run(async () => {
    const user = await requireUser("caja:operar");
    const d = ingresoExtraSchema.parse(input);
    await registrarMovimiento({
      tipo: "INGRESO_EXTRA",
      descripcion: d.descripcion,
      monto: round2(d.monto),
      username: user.username,
      pinAdmin: d.pin,
    });
    revalidar();
  });
}

/** Detalle de una sesión (historial de cierres): movimientos, ventas y resumen guardado. */
export async function detalleSesion(sesionId: number) {
  return run(async () => {
    await requireUser("caja:ver");
    const sid = z.coerce.number().int().positive().parse(sesionId);
    const sesion = await prisma.sesionCaja.findUnique({
      where: { id: sid },
      include: {
        movimientos: { orderBy: { fecha: "asc" } },
        anulaciones: { orderBy: { fecha: "asc" }, select: { id: true, ventaId: true, motivo: true, anuladoPor: true, montoDevueltoEfectivo: true, fecha: true } },
        ventas: {
          orderBy: { fecha: "asc" },
          select: {
            id: true,
            fecha: true,
            total: true,
            activo: true,
            tipoComprobante: true,
            serie: true,
            correlativo: true,
            clienteNombre: true,
            pago: { select: { id: true } },
            pagosVenta: { select: { metodoPago: true, monto: true } },
          },
        },
      },
    });
    if (!sesion) fail("Sesión no encontrada.");
    let resumen: ResumenCaja | null = null;
    if (sesion.resumenJson) {
      if (typeof sesion.resumenJson === "string") {
        try {
          resumen = JSON.parse(sesion.resumenJson) as ResumenCaja;
        } catch {
          resumen = null;
        }
      } else {
        resumen = sesion.resumenJson as unknown as ResumenCaja;
      }
    }
    return plain({ ...sesion, resumen });
  });
}
