import type { Metadata } from "next";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { plain } from "@/lib/serialize";
import { ConfiguracionView } from "./configuracion-view";

export const metadata: Metadata = { title: "Catálogo web" };

export default async function ConfiguracionPage() {
  await requirePage("catalogo:editar");

  const [config, sliders, planes] = await Promise.all([
    prisma.configuracionWeb.findFirst({ orderBy: { id: "asc" } }),
    prisma.sliderWeb.findMany({ orderBy: { id: "asc" } }),
    prisma.membresia.findMany({
      where: { estado: "DISPONIBLE" },
      orderBy: [{ precio: "asc" }, { nombre: "asc" }],
      select: {
        id: true,
        nombre: true,
        precio: true,
        duracionDias: true,
        descripcion: true,
        imagenUrl: true,
        mostrarEnCatalogo: true,
      },
    }),
  ]);

  return (
    <ConfiguracionView
      config={{
        logoUrl: config?.logoUrl ?? null,
        yapeNumber: config?.yapeNumber ?? "",
        yapeTitular: config?.yapeTitular ?? config?.yapeNombre ?? "",
        numeroCuenta: config?.numeroCuenta ?? "",
        cuentaTitular: config?.cuentaTitular ?? "",
        cciNumber: config?.cciNumber ?? "",
      }}
      sliders={sliders}
      planes={plain(planes)}
    />
  );
}
