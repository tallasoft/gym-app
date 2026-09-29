import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { plain } from "@/lib/serialize";
import { today } from "@/lib/dates";
import { PlanesView } from "./planes-view";

export const metadata = { title: "Planes" };

export default async function PlanesPage() {
  await requirePage("membresias:ver");

  const [planes, activas, totales] = await Promise.all([
    prisma.membresia.findMany({
      orderBy: [{ estado: "asc" }, { precio: "asc" }],
      select: {
        id: true,
        nombre: true,
        precio: true,
        precioCuota: true,
        frecuenciaCobroDias: true,
        duracionDias: true,
        descripcion: true,
        permiteCongelamiento: true,
        mostrarEnCatalogo: true,
        estado: true,
      },
    }),
    prisma.suscripcion.groupBy({
      by: ["membresiaId"],
      where: { activo: true, fechaFin: { gte: today() } },
      _count: { _all: true },
    }),
    prisma.suscripcion.groupBy({ by: ["membresiaId"], _count: { _all: true } }),
  ]);

  const act = new Map(activas.map((a) => [a.membresiaId, a._count._all]));
  const tot = new Map(totales.map((a) => [a.membresiaId, a._count._all]));

  const rows = planes.map((p) => ({
    ...p,
    suscripcionesActivas: act.get(p.id) ?? 0,
    suscripcionesTotales: tot.get(p.id) ?? 0,
  }));

  return <PlanesView planes={plain(rows)} />;
}
