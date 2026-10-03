import "server-only";
import { runWithEmpresa } from "@/lib/tenant";
import { expirarSolicitudesProducto } from "@/server/solicitudes";
import { descongelarVencidas } from "@/server/suscripciones";

/**
 * Mantenimiento por empresa sin cron externo.
 *
 * En Vercel no hay un proceso siempre encendido (setInterval / node-cron no sirven), así que las
 * tareas se ejecutan "a demanda": antes de mostrar datos que dependen de ellas (panel del
 * gimnasio, catálogo, nuevos pedidos), como máximo una vez cada INTERVALO_MS por empresa.
 * Si nadie usa la app no corre, pero tampoco hace falta: se pone al día en la siguiente visita.
 * El cron diario de Vercel (/api/cron/solicitudes) queda como respaldo.
 */
const INTERVALO_MS = 10 * 60_000;
const ultimaEjecucion = new Map<number, number>();
const enCurso = new Map<number, Promise<void>>();

/** Tareas periódicas de la empresa actual (también las usa el cron). Son idempotentes. */
export async function tareasPeriodicas() {
  const pedidosExpirados = await expirarSolicitudesProducto(); // pedidos online > 24 h: rechaza y libera stock
  await descongelarVencidas(); // congelamientos cuyo periodo terminó
  return { pedidosExpirados };
}

/** Ejecuta el mantenimiento de la empresa si no se hizo en los últimos minutos. Nunca lanza errores. */
export async function mantenerEmpresa(empresaId: number): Promise<void> {
  const pendiente = enCurso.get(empresaId);
  if (pendiente) return pendiente; // peticiones simultáneas comparten la misma ejecución
  if (Date.now() - (ultimaEjecucion.get(empresaId) ?? 0) < INTERVALO_MS) return;

  ultimaEjecucion.set(empresaId, Date.now());
  const tarea = runWithEmpresa(empresaId, tareasPeriodicas)
    .then(() => undefined)
    .catch((e) => {
      console.error(`[mantenimiento] empresa ${empresaId}`, e);
      ultimaEjecucion.delete(empresaId); // reintentar en la próxima visita
    })
    .finally(() => enCurso.delete(empresaId));
  enCurso.set(empresaId, tarea);
  return tarea;
}
