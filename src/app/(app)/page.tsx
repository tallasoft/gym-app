import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { addDays, nowLocal, toISODate, today } from "@/lib/dates";
import { num } from "@/lib/serialize";
import { round2 } from "@/lib/utils";
import { PRODUCTO_MEMBRESIA } from "@/lib/constants";
import { afluenciaPorHora } from "@/server/asistencia";
import { DashboardView, type DashboardData } from "./dashboard-view";

export const metadata: Metadata = { title: "Dashboard" };

const DIAS_SEMANA = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

const fmtDia = new Intl.DateTimeFormat("es-PE", { timeZone: "UTC", day: "2-digit", month: "short" });
const fmtFechaLarga = new Intl.DateTimeFormat("es-PE", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

export default async function DashboardPage() {
  const user = await requirePage();
  if (!user.permisos.includes("dashboard:ver")) {
    redirect(user.permisos.includes("asistencia:ver") ? "/asistencia" : "/sin-acceso");
  }
  const can = (p: (typeof user.permisos)[number]) => user.permisos.includes(p);

  const ahora = nowLocal();
  const hoy = today();
  const manana = addDays(hoy, 1);
  const en7 = addDays(hoy, 7);
  const desde30 = addDays(hoy, -29);
  const inicioMes = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), 1));

  // Mismas reglas que estadoSuscripcion(): no anulada, no congelada, no vencida y con pago pendiente o cobro vencido.
  const deudaWhere: Prisma.SuscripcionWhereInput = {
    activo: true,
    estaCongelada: false,
    fechaFin: { gt: hoy },
    OR: [{ estadoPago: { not: "PAGADO" } }, { fechaProximoCobro: { lte: hoy } }],
  };
  const stockBajoWhere: Prisma.ProductoWhereInput = {
    activo: true,
    stock: { lte: prisma.producto.fields.stockMinimo },
    NOT: { nombre: { startsWith: PRODUCTO_MEMBRESIA } },
  };

  const [
    sociosActivos,
    sociosNuevosMes,
    suscripcionesVigentes,
    ventasHoy,
    asistenciasHoy,
    deudas,
    stockBajoCount,
    stockBajo,
    porVencerRaw,
    ventas30,
    asistencias30,
    afluencia,
    solMembresia,
    solProducto,
    solMembresiaCount,
    solProductoCount,
    ultimosSocios,
  ] = await Promise.all([
    prisma.socio.count({ where: { estado: "ACTIVO" } }),
    prisma.socio.count({ where: { fechaCreacion: { gte: inicioMes } } }),
    prisma.suscripcion.count({
      where: { activo: true, estaCongelada: false, fechaInicio: { lte: hoy }, fechaFin: { gt: hoy } },
    }),
    prisma.venta.aggregate({
      where: { activo: true, fecha: { gte: hoy, lt: manana } },
      _sum: { total: true },
      _count: { _all: true },
    }),
    prisma.asistencia.count({ where: { fechaHoraIngreso: { gte: hoy, lt: manana } } }),
    prisma.suscripcion.count({ where: deudaWhere }),
    prisma.producto.count({ where: stockBajoWhere }),
    prisma.producto.findMany({
      where: stockBajoWhere,
      orderBy: [{ stock: "asc" }, { nombre: "asc" }],
      take: 6,
      select: { id: true, nombre: true, stock: true, stockMinimo: true },
    }),
    prisma.suscripcion.findMany({
      where: { activo: true, fechaFin: { gte: hoy, lte: en7 }, socio: { estado: "ACTIVO" } },
      orderBy: { fechaFin: "asc" },
      take: 60,
      select: {
        id: true,
        socioId: true,
        fechaFin: true,
        socio: { select: { id: true, nombreCompleto: true, telefono: true } },
        membresia: { select: { nombre: true } },
      },
    }),
    prisma.venta.findMany({
      where: { activo: true, fecha: { gte: desde30, lt: manana } },
      select: { fecha: true, total: true, pago: { select: { id: true } } },
    }),
    prisma.asistencia.findMany({
      where: { fechaHoraIngreso: { gte: desde30, lt: manana } },
      select: { fechaHoraIngreso: true },
    }),
    afluenciaPorHora(30),
    prisma.solicitudMembresia.findMany({
      where: { estado: "PENDIENTE" },
      orderBy: { fechaSolicitud: "desc" },
      take: 5,
      select: {
        id: true,
        nombreCompleto: true,
        dni: true,
        fechaSolicitud: true,
        membresia: { select: { nombre: true, precio: true } },
      },
    }),
    prisma.solicitudProducto.findMany({
      where: { estado: "PENDIENTE" },
      orderBy: { fechaSolicitud: "desc" },
      take: 5,
      select: { id: true, nombreCompleto: true, dni: true, fechaSolicitud: true, total: true, _count: { select: { items: true } } },
    }),
    prisma.solicitudMembresia.count({ where: { estado: "PENDIENTE" } }),
    prisma.solicitudProducto.count({ where: { estado: "PENDIENTE" } }),
    prisma.socio.findMany({
      orderBy: { id: "desc" },
      take: 5,
      select: { id: true, nombreCompleto: true, dni: true, estado: true, fechaCreacion: true },
    }),
  ]);

  // Vencen pronto: descartar socios que ya renovaron (tienen otra suscripción que termina después).
  const socioIds = [...new Set(porVencerRaw.map((s) => s.socioId))];
  const renovados = socioIds.length
    ? await prisma.suscripcion.findMany({
        where: { socioId: { in: socioIds }, activo: true, fechaFin: { gt: en7 } },
        select: { socioId: true },
        distinct: ["socioId"],
      })
    : [];
  const renovadosSet = new Set(renovados.map((r) => r.socioId));
  const vistos = new Set<number>();
  const porVencer = porVencerRaw.filter((s) => {
    if (renovadosSet.has(s.socioId) || vistos.has(s.socioId)) return false;
    vistos.add(s.socioId);
    return true;
  });

  // Ingresos por día (últimos 30 días): planes = ventas con pago de suscripción.
  const ingresosMap = new Map<string, { planes: number; productos: number }>();
  for (let i = 0; i < 30; i++) ingresosMap.set(toISODate(addDays(desde30, i)), { planes: 0, productos: 0 });
  for (const v of ventas30) {
    const row = ingresosMap.get(toISODate(v.fecha));
    if (!row) continue;
    if (v.pago) row.planes += num(v.total);
    else row.productos += num(v.total);
  }
  const ingresos = [...ingresosMap.entries()].map(([dia, r]) => ({
    dia,
    label: fmtDia.format(new Date(`${dia}T00:00:00Z`)).replace(".", ""),
    planes: round2(r.planes),
    productos: round2(r.productos),
  }));
  const totalPlanes30 = round2(ingresos.reduce((a, r) => a + r.planes, 0));
  const totalProductos30 = round2(ingresos.reduce((a, r) => a + r.productos, 0));

  // Asistencias por día de semana (lunes primero).
  const semanaCounts = new Array<number>(7).fill(0);
  for (const a of asistencias30) semanaCounts[(a.fechaHoraIngreso.getUTCDay() + 6) % 7]++;
  const semana = DIAS_SEMANA.map((dia, i) => ({ dia, total: semanaCounts[i] }));

  const data: DashboardData = {
    username: user.username,
    fecha: capitalize(fmtFechaLarga.format(hoy)),
    horaLocal: ahora.getUTCHours(),
    kpis: {
      sociosActivos,
      sociosNuevosMes,
      suscripcionesVigentes,
      ingresosHoy: round2(num(ventasHoy._sum.total)),
      ventasHoy: ventasHoy._count._all,
      asistenciasHoy,
      promedioAsistencias: Math.round(asistencias30.length / 30),
      vencen7: porVencer.length,
      deudas,
      stockBajo: stockBajoCount,
    },
    ingresos,
    totalPlanes30,
    totalProductos30,
    afluencia,
    semana,
    porVencer: porVencer.slice(0, 8).map((s) => ({
      id: s.id,
      socioId: s.socio.id,
      nombre: s.socio.nombreCompleto,
      telefono: s.socio.telefono,
      plan: s.membresia.nombre,
      fechaFin: s.fechaFin,
      dias: Math.round((s.fechaFin.getTime() - hoy.getTime()) / 86_400_000),
    })),
    solicitudes: {
      membresias: solMembresiaCount,
      productos: solProductoCount,
      items: [
        ...solMembresia.map((s) => ({
          key: `m-${s.id}`,
          tipo: "membresia" as const,
          codigo: `SOL-${s.id}`,
          nombre: s.nombreCompleto,
          dni: s.dni,
          fecha: s.fechaSolicitud,
          detalle: s.membresia.nombre,
          monto: num(s.membresia.precio),
        })),
        ...solProducto.map((s) => ({
          key: `p-${s.id}`,
          tipo: "producto" as const,
          codigo: `SOL-${s.id}`,
          nombre: s.nombreCompleto,
          dni: s.dni,
          fecha: s.fechaSolicitud,
          detalle: `${s._count.items} ${s._count.items === 1 ? "producto" : "productos"}`,
          monto: num(s.total),
        })),
      ]
        .sort((a, b) => b.fecha.getTime() - a.fecha.getTime())
        .slice(0, 6),
    },
    ultimosSocios,
    stockBajo,
    links: {
      socios: can("socios:ver"),
      productos: can("productos:ver"),
      ventas: can("ventas:ver"),
      asistencia: can("asistencia:ver"),
      solicitudes: can("solicitudes:ver"),
    },
  };

  return <DashboardView data={data} />;
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
