import type { Metadata } from "next";
import { requirePage } from "@/lib/auth";
import { prisma, prismaBase } from "@/lib/prisma";
import { today, addDays } from "@/lib/dates";
import { TemaEmpresa } from "@/components/app/tema-empresa";
import { KioscoClient } from "./kiosco-client";

export const metadata: Metadata = {
  title: "Kiosco de Acceso · Control de Entrada",
  description: "Pantalla completa de control de acceso para torniquetes, molinetes y recepción.",
};

export default async function KioscoPage() {
  const user = await requirePage("asistencia:registrar");
  const hoy = today();
  const manana = addDays(hoy, 1);

  const [config, apariencia, ingresosHoy] = await Promise.all([
    prisma.configuracionWeb.findFirst({ select: { logoUrl: true } }),
    prismaBase.empresaApariencia.findUnique({ where: { empresaId: user.empresaId } }),
    prisma.asistencia.findMany({
      where: { fechaHoraIngreso: { gte: hoy, lt: manana } },
      orderBy: { fechaHoraIngreso: "desc" },
      take: 10,
      select: {
        id: true,
        fechaHoraIngreso: true,
        socio: { select: { id: true, nombreCompleto: true, dni: true } },
      },
    }),
  ]);

  return (
    <>
      <TemaEmpresa apariencia={apariencia} />
      <KioscoClient
        empresa={{
          nombre: user.empresa.nombre,
          logoUrl: config?.logoUrl ?? user.empresa.logoUrl,
        }}
        ingresosIniciales={ingresosHoy}
      />
    </>
  );
}
