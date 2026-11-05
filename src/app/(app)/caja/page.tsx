import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { num, plain } from "@/lib/serialize";
import { construirResumen, getSesionActiva, ultimaSesionCerrada } from "@/server/caja";
import { ROL_ADMIN } from "@/lib/permissions";
import { CajaView } from "./caja-view";
import type { ResumenVisible } from "./types";

export const metadata = { title: "Caja" };

export default async function CajaPage() {
  const user = await requirePage("caja:ver");
  const esAdmin = user.rol === ROL_ADMIN || user.plataforma;

  const [sesion, ultima, historial] = await Promise.all([
    getSesionActiva(),
    ultimaSesionCerrada(),
    prisma.sesionCaja.findMany({
      where: { estado: { not: "ABIERTA" } },
      select: {
        id: true,
        turno: true,
        username: true,
        aperturaAt: true,
        cierreAt: true,
        montoInicial: true,
        montoFinalEsperado: true,
        montoFinalReal: true,
        diferencia: true,
        fondoParaSiguiente: true,
        estado: true,
        observaciones: true,
      },
      orderBy: { aperturaAt: "desc" },
      take: 300,
    }),
  ]);

  let actual = null;
  if (sesion) {
    const [r, movimientos, ventas] = await Promise.all([
      construirResumen(sesion.id),
      prisma.movimientoCaja.findMany({
        where: { sesionId: sesion.id },
        select: { id: true, tipo: true, descripcion: true, monto: true, username: true, autorizadoPor: true, fecha: true },
        orderBy: { fecha: "desc" },
      }),
      prisma.venta.findMany({
        where: { sesionId: sesion.id },
        select: {
          id: true,
          fecha: true,
          total: true,
          activo: true,
          tipoComprobante: true,
          serie: true,
          correlativo: true,
          clienteNombre: true,
          creadoPor: true,
          socio: { select: { nombreCompleto: true } },
          pagosVenta: { select: { metodoPago: true, monto: true } },
          pago: { select: { suscripcion: { select: { membresia: { select: { nombre: true } } } } } },
          detalles: { select: { cantidad: true, producto: { select: { nombre: true } } } },
        },
        orderBy: { fecha: "desc" },
      }),
    ]);

    // Cierre ciego: nunca se envía al cliente el efectivo esperado mientras la caja está abierta.
    const resumen: ResumenVisible = {
      montoInicial: r.montoInicial,
      detalle: r.detalle,
      ingresosPlanes: r.ingresosPlanes,
      ingresosProductos: r.ingresosProductos,
      totalIngresos: r.totalIngresos,
      totalIngresosExtra: r.totalIngresosExtra,
      totalEgresos: r.totalEgresos,
      totalRetiros: r.totalRetiros,
      cantidadVentas: r.cantidadVentas,
    };

    actual = {
      sesion: {
        id: sesion.id,
        turno: sesion.turno,
        username: sesion.username,
        aperturaAt: sesion.aperturaAt,
        montoInicial: num(sesion.montoInicial),
        observaciones: sesion.observaciones,
      },
      resumen,
      movimientos: plain(movimientos),
      ventas: plain(ventas),
    };
  }

  return (
    <CajaView
      actual={actual}
      fondoSugerido={num(ultima?.fondoParaSiguiente)}
      ultimoCierre={ultima ? { username: ultima.username, cierreAt: ultima.cierreAt, turno: ultima.turno } : null}
      historial={plain(historial)}
      puedeOperar={user.permisos.includes("caja:operar")}
      usuario={user.username}
      esAdmin={esAdmin}
    />
  );
}
