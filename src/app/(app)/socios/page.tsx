import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { plain } from "@/lib/serialize";
import { estadoSuscripcion } from "@/lib/estado";
import { SociosView, type SocioRow } from "./socios-view";

export const metadata = { title: "Socios" };

export default async function SociosPage() {
  await requirePage("socios:ver");

  const [socios, conRostro] = await Promise.all([
    prisma.socio.findMany({
      select: {
        id: true,
        nombreCompleto: true,
        dni: true,
        ruc: true,
        razonSocial: true,
        telefono: true,
        email: true,
        fechaNacimiento: true,
        estado: true,
        fechaCreacion: true,
        suscripciones: {
          where: { activo: true },
          orderBy: { fechaFin: "desc" },
          take: 1,
          select: {
            id: true,
            activo: true,
            estaCongelada: true,
            estadoPago: true,
            fechaInicio: true,
            fechaFin: true,
            fechaProximoCobro: true,
            membresia: { select: { nombre: true } },
          },
        },
      },
      orderBy: { nombreCompleto: "asc" },
    }),
    prisma.socio.findMany({ where: { faceDescriptor: { not: null } }, select: { id: true } }),
  ]);

  const rostros = new Set(conRostro.map((s) => s.id));

  const rows: SocioRow[] = socios.map(({ suscripciones, ...s }) => {
    const sus = suscripciones[0];
    return {
      ...s,
      rostro: rostros.has(s.id),
      plan: sus
        ? {
            suscripcionId: sus.id,
            nombre: sus.membresia.nombre,
            fechaFin: sus.fechaFin,
            estado: estadoSuscripcion(sus),
          }
        : null,
    };
  });

  return <SociosView socios={plain(rows)} />;
}
