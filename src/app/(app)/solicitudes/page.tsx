import type { Metadata } from "next";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { plain } from "@/lib/serialize";
import { getSesionActiva } from "@/server/caja";
import { expirarSolicitudesPendientes } from "@/server/solicitudes";
import { SolicitudesView, type ConteoEstados } from "./solicitudes-view";

export const metadata: Metadata = { title: "Solicitudes online" };

/** Máximo de solicitudes (no pendientes) cargadas por tipo; las pendientes siempre se cargan todas. */
const LIMITE_HISTORICO = 500;

function conteo(rows: { estado: string; _count: { _all: number } }[]): ConteoEstados {
  const c: ConteoEstados = { PENDIENTE: 0, APROBADA: 0, RECHAZADA: 0, ENTREGADO: 0, EXPIRADA: 0, TODAS: 0 };
  for (const r of rows) {
    if (r.estado in c) c[r.estado as keyof ConteoEstados] = r._count._all;
    c.TODAS += r._count._all;
  }
  return c;
}

export default async function SolicitudesPage({ searchParams }: PageProps<"/solicitudes">) {
  const user = await requirePage("solicitudes:ver");
  const { tab } = await searchParams;

  // Validación lazy: expira pedidos online pendientes > 24 horas y libera su stock reservado de forma atómica
  await expirarSolicitudesPendientes();

  const membresiaSelect = {
    id: true,
    dni: true,
    nombreCompleto: true,
    telefono: true,
    email: true,
    numeroOperacion: true,
    comprobanteUrl: true,
    estado: true,
    fechaSolicitud: true,
    membresia: { select: { id: true, nombre: true, precio: true, duracionDias: true } },
  } as const;

  const productoSelect = {
    id: true,
    dni: true,
    nombreCompleto: true,
    telefono: true,
    email: true,
    numeroOperacion: true,
    comprobanteUrl: true,
    estado: true,
    fechaSolicitud: true,
    total: true,
    ventaId: true,
    items: {
      select: { id: true, cantidad: true, precioUnitario: true, producto: { select: { id: true, nombre: true } } },
    },
  } as const;

  const [
    memPendientes,
    memHistorico,
    prodPendientes,
    prodHistorico,
    memConteo,
    prodConteo,
    caja,
  ] = await Promise.all([
    prisma.solicitudMembresia.findMany({
      where: { estado: "PENDIENTE" },
      orderBy: { fechaSolicitud: "desc" },
      select: membresiaSelect,
    }),
    prisma.solicitudMembresia.findMany({
      where: { estado: { not: "PENDIENTE" } },
      orderBy: { fechaSolicitud: "desc" },
      take: LIMITE_HISTORICO,
      select: membresiaSelect,
    }),
    prisma.solicitudProducto.findMany({
      where: { estado: "PENDIENTE" },
      orderBy: { fechaSolicitud: "desc" },
      select: productoSelect,
    }),
    prisma.solicitudProducto.findMany({
      where: { estado: { not: "PENDIENTE" } },
      orderBy: { fechaSolicitud: "desc" },
      take: LIMITE_HISTORICO,
      select: productoSelect,
    }),
    prisma.solicitudMembresia.groupBy({ by: ["estado"], _count: { _all: true } }),
    prisma.solicitudProducto.groupBy({ by: ["estado"], _count: { _all: true } }),
    getSesionActiva(),
  ]);

  const tabInicial =
    tab === "productos" || tab === "membresias"
      ? tab
      : memPendientes.length === 0 && prodPendientes.length > 0
        ? "productos"
        : "membresias";

  return (
    <SolicitudesView
      membresias={plain([...memPendientes, ...memHistorico])}
      productos={plain([...prodPendientes, ...prodHistorico])}
      conteoMembresias={conteo(memConteo)}
      conteoProductos={conteo(prodConteo)}
      cajaAbierta={!!caja}
      canAprobar={user.permisos.includes("solicitudes:aprobar")}
      canCaja={user.permisos.includes("caja:ver")}
      initialTab={tabInicial}
    />
  );
}
