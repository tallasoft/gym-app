import { tareasPeriodicas } from "@/server/mantenimiento";
import { generarMensualidades, inicioDeMes } from "@/server/plataforma/cobranza";
import { today } from "@/lib/dates";
import { porCadaEmpresa } from "@/server/cron";
import { cronUnauthorized } from "../auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Respaldo diario (Vercel Hobby solo permite crons diarios). Lo habitual es que estas tareas
 * ya se hayan ejecutado a demanda al usar la app (ver src/server/mantenimiento.ts):
 *  - Rechaza pedidos online pendientes con más de 24 h y libera el stock reservado.
 *  - Descongela suscripciones cuyo periodo de congelamiento ya terminó.
 *  - Emite las mensualidades del mes que PUKIO cobra a cada gimnasio (cobranza de la plataforma).
 */
export async function GET(req: Request) {
  const denied = cronUnauthorized(req);
  if (denied) return denied;
  try {
    const empresas = await porCadaEmpresa(tareasPeriodicas);
    const mensualidadesEmitidas = await generarMensualidades(inicioDeMes(today()), "cron");
    return Response.json({ ok: empresas.every((e) => e.ok), empresas, mensualidadesEmitidas });
  } catch (e) {
    console.error("cron/solicitudes", e);
    return Response.json({ ok: false, error: "Error al ejecutar la tarea" }, { status: 500 });
  }
}
