import { notFound } from "next/navigation";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { plain } from "@/lib/serialize";
import { addDays, today } from "@/lib/dates";
import { estadoSuscripcion } from "@/lib/estado";
import { obtenerUltimoMotivoInactivacion } from "@/server/socios-historial";
import { SocioDetailView } from "./socio-detail-view";

export async function generateMetadata({ params }: PageProps<"/socios/[id]">) {
  const { id } = await params;
  const socio = Number.isInteger(Number(id))
    ? await prisma.socio.findUnique({ where: { id: Number(id) }, select: { nombreCompleto: true } })
    : null;
  return { title: socio ? socio.nombreCompleto : "Socio" };
}

function contarMuestras(json: string | null): number {
  if (!json?.trim()) return 0;
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return 0;
    return Array.isArray(parsed[0]) ? parsed.length : parsed.length > 0 ? 1 : 0;
  } catch {
    return 0;
  }
}

export default async function SocioDetailPage({ params }: PageProps<"/socios/[id]">) {
  await requirePage("socios:ver");
  const { id: idParam } = await params;
  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const socio = await prisma.socio.findUnique({ where: { id } });
  if (!socio) notFound();

  const desde30 = addDays(today(), -29);

  const [suscripciones, pagos, asistencias, asistencias30, ultimoMotivo] = await Promise.all([
    prisma.suscripcion.findMany({
      where: { socioId: id },
      orderBy: [{ fechaInicio: "desc" }, { id: "desc" }],
      include: {
        membresia: { select: { id: true, nombre: true, precio: true, precioCuota: true, frecuenciaCobroDias: true } },
        congelamientos: { orderBy: { id: "desc" }, take: 1, select: { fechaFin: true, motivo: true } },
      },
    }),
    prisma.pago.findMany({
      where: { suscripcion: { socioId: id } },
      orderBy: { fechaPago: "desc" },
      select: {
        id: true,
        monto: true,
        fechaPago: true,
        metodoPago: true,
        comentario: true,
        suscripcion: { select: { membresia: { select: { nombre: true } } } },
        venta: { select: { id: true, tipoComprobante: true, serie: true, correlativo: true, activo: true, estadoSunat: true } },
      },
    }),
    prisma.asistencia.findMany({
      where: { socioId: id },
      orderBy: { fechaHoraIngreso: "desc" },
      take: 50,
      select: { id: true, fechaHoraIngreso: true },
    }),
    prisma.asistencia.count({ where: { socioId: id, fechaHoraIngreso: { gte: desde30 } } }),
    obtenerUltimoMotivoInactivacion(id).catch(() => null),
  ]);

  const { faceDescriptor, ...datos } = socio;

  const subs = suscripciones.map((s) => ({
    id: s.id,
    fechaInicio: s.fechaInicio,
    fechaFin: s.fechaFin,
    fechaProximoCobro: s.fechaProximoCobro,
    estadoPago: s.estadoPago,
    estaCongelada: s.estaCongelada,
    diasAcumuladosPausa: s.diasAcumuladosPausa,
    motivoCongelacion: s.motivoCongelacion,
    congeladaHasta: s.estaCongelada ? (s.congelamientos[0]?.fechaFin ?? null) : null,
    activo: s.activo,
    membresia: s.membresia,
    estado: estadoSuscripcion(s),
  }));

  // Plan actual: la suscripción no anulada con fecha fin más lejana.
  const actual =
    subs
      .filter((s) => s.activo)
      .sort((a, b) => b.fechaFin.getTime() - a.fechaFin.getTime())[0] ?? null;

  const totalPagado = pagos.reduce((acc, p) => (p.venta && !p.venta.activo ? acc : acc + p.monto.toNumber()), 0);

  return (
    <SocioDetailView
      socio={plain(datos)}
      muestrasRostro={contarMuestras(faceDescriptor)}
      suscripciones={plain(subs)}
      actualId={actual?.id ?? null}
      pagos={plain(pagos)}
      asistencias={asistencias}
      ultimoMotivo={plain(ultimoMotivo)}
      resumen={{
        totalPagado,
        asistencias30,
        ultimoIngreso: asistencias[0]?.fechaHoraIngreso ?? null,
      }}
    />
  );
}
