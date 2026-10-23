import { prisma } from "@/lib/prisma";
import { addBusinessDays, toISODate, today } from "@/lib/dates";
import { num } from "@/lib/serialize";
import { mailAlertaVencimiento } from "@/lib/integrations/email";
import { porCadaEmpresa } from "@/server/cron";
import { cronUnauthorized } from "../auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Tarea diaria (08:00 Lima): en cada gimnasio, avisa por correo a los socios cuyo plan
 * vence en exactamente 5 días hábiles.
 */
export async function GET(req: Request) {
  const denied = cronUnauthorized(req);
  if (denied) return denied;
  try {
    const objetivo = addBusinessDays(today(), 5);
    const empresas = await porCadaEmpresa(async () => {
      const suscripciones = await prisma.suscripcion.findMany({
        where: { activo: true, fechaFin: objetivo, socio: { email: { not: null } } },
        include: {
          socio: { select: { nombreCompleto: true, dni: true, email: true } },
          membresia: { select: { nombre: true, duracionDias: true, precio: true } },
        },
      });
      for (const s of suscripciones) {
        try {
          await mailAlertaVencimiento({ ...s, membresia: { ...s.membresia, precio: num(s.membresia.precio) } });
        } catch (e) {
          console.error(`Alerta de vencimiento (suscripción ${s.id})`, e);
        }
      }
      return { enviados: suscripciones.length };
    });
    return Response.json({ ok: empresas.every((e) => e.ok), fechaObjetivo: toISODate(objetivo), empresas });
  } catch (e) {
    console.error("cron/alertas-vencimiento", e);
    return Response.json({ ok: false, error: "Error al ejecutar la tarea" }, { status: 500 });
  }
}
