import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { plain } from "@/lib/serialize";
import { daysBetween, today } from "@/lib/dates";
import { estadoSuscripcion } from "@/lib/estado";
import { getSesionActiva } from "@/server/caja";
import { descongelarVencidas } from "@/server/suscripciones";
import { SuscripcionesView } from "./suscripciones-view";

export const metadata = { title: "Suscripciones" };

const socioSelect = {
  id: true,
  nombreCompleto: true,
  dni: true,
  ruc: true,
  razonSocial: true,
  estado: true,
  telefono: true,
  email: true,
} as const;

export default async function SuscripcionesPage({ searchParams }: PageProps<"/suscripciones">) {
  await requirePage("socios:ver");
  const sp = await searchParams;
  const venderParam = Array.isArray(sp.vender) ? sp.vender[0] : sp.vender;
  const venderId = venderParam && /^\d+$/.test(venderParam) ? Number(venderParam) : null;

  await descongelarVencidas();

  const [suscripciones, planes, caja, venderSocio] = await Promise.all([
    prisma.suscripcion.findMany({
      orderBy: [{ fechaInicio: "desc" }, { id: "desc" }],
      include: {
        socio: { select: socioSelect },
        membresia: {
          select: {
            id: true,
            nombre: true,
            precio: true,
            precioCuota: true,
            frecuenciaCobroDias: true,
            duracionDias: true,
            permiteCongelamiento: true,
          },
        },
        congelamientos: { orderBy: { id: "desc" }, take: 1, select: { fechaFin: true } },
      },
    }),
    prisma.membresia.findMany({
      where: { estado: "DISPONIBLE" },
      orderBy: [{ precio: "asc" }, { nombre: "asc" }],
      select: {
        id: true,
        nombre: true,
        precio: true,
        precioCuota: true,
        frecuenciaCobroDias: true,
        duracionDias: true,
        descripcion: true,
      },
    }),
    getSesionActiva(),
    venderId ? prisma.socio.findUnique({ where: { id: venderId }, select: socioSelect }) : Promise.resolve(null),
  ]);

  // Suscripción "vigente" por socio: la más reciente no anulada (o la última si todas están anuladas).
  const ultimaPorSocio = new Map<number, { id: number; activo: boolean }>();
  for (const s of suscripciones) {
    const prev = ultimaPorSocio.get(s.socioId);
    if (!prev || (!prev.activo && s.activo)) ultimaPorSocio.set(s.socioId, { id: s.id, activo: s.activo });
  }

  const hoy = today();
  const rows = suscripciones.map((s) => ({
    id: s.id,
    socio: s.socio,
    membresia: s.membresia,
    fechaInicio: s.fechaInicio,
    fechaFin: s.fechaFin,
    fechaProximoCobro: s.fechaProximoCobro,
    estadoPago: s.estadoPago,
    estaCongelada: s.estaCongelada,
    motivoCongelacion: s.motivoCongelacion,
    congeladaHasta: s.estaCongelada ? (s.congelamientos[0]?.fechaFin ?? null) : null,
    diasAcumuladosPausa: s.diasAcumuladosPausa,
    activo: s.activo,
    estado: estadoSuscripcion(s),
    diasRestantes: daysBetween(hoy, s.fechaFin),
    esUltima: ultimaPorSocio.get(s.socioId)?.id === s.id,
  }));

  return (
    <SuscripcionesView
      suscripciones={plain(rows)}
      planes={plain(planes)}
      cajaAbierta={!!caja}
      venderSocio={venderSocio && venderSocio.estado === "ACTIVO" ? venderSocio : null}
    />
  );
}
