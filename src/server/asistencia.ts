import "server-only";
import { prisma } from "@/lib/prisma";
import { addDays, addMinutes, nowLocal } from "@/lib/dates";
import { validarAcceso } from "@/server/suscripciones";
import { empresaActual } from "@/lib/tenant";

export type ResultadoIngreso =
  | { ok: true; socio: { id: number; nombreCompleto: string; dni: string }; hora: Date; plan: string; venceEl: Date }
  | { ok: false; motivo: string; socio?: { id: number; nombreCompleto: string; dni: string } };

/** Registra el ingreso de un socio por DNI aplicando todas las reglas de acceso. */
export async function registrarIngreso(dni: string): Promise<ResultadoIngreso> {
  if (!/^\d{8}$/.test(dni)) return { ok: false, motivo: "El DNI debe tener 8 dígitos." };

  const socio = await prisma.socio.findFirst({ where: { dni }, select: { id: true, nombreCompleto: true, dni: true, estado: true } });
  if (!socio) return { ok: false, motivo: `No se encontró ningún socio con DNI ${dni}.` };
  const info = { id: socio.id, nombreCompleto: socio.nombreCompleto, dni: socio.dni };
  if (socio.estado === "INACTIVO") {
    return { ok: false, socio: info, motivo: "ACCESO DENEGADO. El perfil del socio se encuentra INACTIVO." };
  }

  let sus;
  try {
    sus = await validarAcceso(socio.id);
  } catch (e) {
    return { ok: false, socio: info, motivo: (e as Error).message };
  }

  const ahora = nowLocal();
  const reciente = await prisma.asistencia.count({
    where: { socioId: socio.id, fechaHoraIngreso: { gte: addMinutes(ahora, -30) } },
  });
  if (reciente > 0) {
    return { ok: false, socio: info, motivo: `${socio.nombreCompleto} ya registró su ingreso en los últimos 30 minutos.` };
  }

  await prisma.asistencia.create({ data: { empresaId: await empresaActual(), socioId: socio.id, fechaHoraIngreso: ahora } });
  const plan = await prisma.membresia.findUnique({ where: { id: sus.membresiaId }, select: { nombre: true } });
  return { ok: true, socio: info, hora: ahora, plan: plan?.nombre ?? "", venceEl: sus.fechaFin };
}

/** Afluencia por hora (6–22) de los últimos N días. */
export async function afluenciaPorHora(dias = 30) {
  const desde = addDays(nowLocal(), -dias);
  const rows = await prisma.asistencia.findMany({
    where: { fechaHoraIngreso: { gte: desde } },
    select: { fechaHoraIngreso: true },
  });
  const map = new Map<number, number>();
  for (let h = 6; h <= 22; h++) map.set(h, 0);
  for (const r of rows) {
    const h = r.fechaHoraIngreso.getUTCHours();
    if (map.has(h)) map.set(h, map.get(h)! + 1);
  }
  return [...map.entries()].map(([hora, total]) => ({ hora, total }));
}
