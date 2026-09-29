import type { Metadata } from "next";
import type { Prisma } from "@/generated/prisma/client";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { addDays, parseISODate, toISODate, today } from "@/lib/dates";
import { AsistenciaView } from "./asistencia-view";

export const metadata: Metadata = { title: "Control de acceso" };

const MAX_HISTORIAL = 2000;

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function AsistenciaPage({ searchParams }: PageProps<"/asistencia">) {
  const user = await requirePage("asistencia:ver");
  const sp = await searchParams;

  const hoy = today();
  const manana = addDays(hoy, 1);

  // Filtros del historial (por defecto: últimos 7 días)
  const desdeStr = one(sp.desde) ?? "";
  const hastaStr = one(sp.hasta) ?? "";
  const q = (one(sp.q) ?? "").trim();
  const desde = parseISODate(desdeStr) ?? addDays(hoy, -6);
  let hasta = parseISODate(hastaStr) ?? hoy;
  if (hasta < desde) hasta = desde;
  const tab = one(sp.tab) === "historial" || desdeStr || hastaStr || q ? "historial" : "control";

  const historialWhere: Prisma.AsistenciaWhereInput = {
    fechaHoraIngreso: { gte: desde, lt: addDays(hasta, 1) },
    ...(q
      ? { socio: { OR: [{ nombreCompleto: { contains: q, mode: "insensitive" } }, { dni: { startsWith: q } }] } }
      : {}),
  };

  const [ingresosHoy, historial, totalHistorial] = await Promise.all([
    prisma.asistencia.findMany({
      where: { fechaHoraIngreso: { gte: hoy, lt: manana } },
      orderBy: { fechaHoraIngreso: "desc" },
      select: { id: true, fechaHoraIngreso: true, socio: { select: { id: true, nombreCompleto: true, dni: true } } },
    }),
    prisma.asistencia.findMany({
      where: historialWhere,
      orderBy: { fechaHoraIngreso: "desc" },
      take: MAX_HISTORIAL,
      select: { id: true, fechaHoraIngreso: true, socio: { select: { id: true, nombreCompleto: true, dni: true } } },
    }),
    prisma.asistencia.count({ where: historialWhere }),
  ]);

  return (
    <AsistenciaView
      canRegistrar={user.permisos.includes("asistencia:registrar")}
      ingresosHoy={ingresosHoy}
      historial={historial}
      totalHistorial={totalHistorial}
      maxHistorial={MAX_HISTORIAL}
      filtros={{ desde: toISODate(desde), hasta: toISODate(hasta), q }}
      initialTab={tab}
    />
  );
}
