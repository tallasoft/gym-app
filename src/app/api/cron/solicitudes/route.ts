import { expirarSolicitudesProducto } from "@/server/solicitudes";
import { descongelarVencidas } from "@/server/suscripciones";
import { porCadaEmpresa } from "@/server/cron";
import { cronUnauthorized } from "../auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Tarea horaria:
 *  - Rechaza pedidos online pendientes con más de 24 h y libera el stock reservado.
 *  - Descongela suscripciones cuyo periodo de congelamiento ya terminó.
 */
export async function GET(req: Request) {
  const denied = cronUnauthorized(req);
  if (denied) return denied;
  try {
    const empresas = await porCadaEmpresa(async () => {
      const pedidosExpirados = await expirarSolicitudesProducto();
      await descongelarVencidas();
      return { pedidosExpirados };
    });
    return Response.json({ ok: empresas.every((e) => e.ok), empresas });
  } catch (e) {
    console.error("cron/solicitudes", e);
    return Response.json({ ok: false, error: "Error al ejecutar la tarea" }, { status: 500 });
  }
}
