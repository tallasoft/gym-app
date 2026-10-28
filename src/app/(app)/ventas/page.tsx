import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { plain } from "@/lib/serialize";
import { addDays, parseISODate, toISODate, today } from "@/lib/dates";
import { getSesionActiva } from "@/server/caja";
import { VentasView } from "./ventas-view";

export const metadata = { title: "Ventas" };

export default async function VentasPage({ searchParams }: PageProps<"/ventas">) {
  const [user, sesionActiva] = await Promise.all([
    requirePage("ventas:ver"),
    getSesionActiva(),
  ]);
  const sp = await searchParams;
  const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

  const hoy = today();
  let desde = parseISODate(str(sp.desde)) ?? addDays(hoy, -29);
  let hasta = parseISODate(str(sp.hasta)) ?? hoy;
  if (desde > hasta) [desde, hasta] = [hasta, desde];

  // Columnas DATETIME en hora local "naive": rango [desde 00:00, hasta+1 00:00)
  const inicio = new Date(Date.UTC(desde.getUTCFullYear(), desde.getUTCMonth(), desde.getUTCDate()));
  const fin = addDays(new Date(Date.UTC(hasta.getUTCFullYear(), hasta.getUTCMonth(), hasta.getUTCDate())), 1);

  const ventas = await prisma.venta.findMany({
    where: { fecha: { gte: inicio, lt: fin } },
    select: {
      id: true,
      fecha: true,
      total: true,
      totalEfectivo: true,
      tipoComprobante: true,
      serie: true,
      correlativo: true,
      estadoSunat: true,
      clienteNombre: true,
      clienteDocumento: true,
      enlacePdfTicket: true,
      enlacePdfA4: true,
      enlaceXmlFirmado: true,
      enlaceXmlSinFirmar: true,
      activo: true,
      motivoAnulacion: true,
      anuladoPor: true,
      anuladoAt: true,
      creadoPor: true,
      sesionId: true,
      socio: { select: { id: true, nombreCompleto: true, dni: true, ruc: true, razonSocial: true } },
      detalles: {
        select: { id: true, cantidad: true, precioUnitario: true, subtotal: true, producto: { select: { nombre: true } } },
      },
      pagosVenta: { select: { metodoPago: true, monto: true } },
      pago: { select: { id: true, suscripcion: { select: { id: true, membresia: { select: { nombre: true } } } } } },
    },
    orderBy: { fecha: "desc" },
    take: 5000,
  });

  return (
    <VentasView
      ventas={plain(ventas)}
      desde={toISODate(desde)}
      hasta={toISODate(hasta)}
      hoy={toISODate(hoy)}
      perms={{
        anular: user.permisos.includes("ventas:anular"),
        // Emitir boleta/factura desde una nota requiere el módulo de facturación
        emitir: user.permisos.includes("ventas:crear") && user.modulos.includes("FACTURACION"),
      }}
      sesionActivaId={sesionActiva?.id ?? null}
    />
  );
}
