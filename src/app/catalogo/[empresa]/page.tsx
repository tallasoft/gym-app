import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma, prismaBase } from "@/lib/prisma";
import { plain } from "@/lib/serialize";
import { runWithEmpresa } from "@/lib/tenant";
import { PRODUCTO_MEMBRESIA } from "@/lib/constants";
import { catalogoPorSlug } from "@/server/publico";
import { mantenerEmpresa } from "@/server/mantenimiento";
import { CatalogoView } from "../catalogo-view";
import { TemaEmpresa } from "@/components/app/tema-empresa";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/catalogo/[empresa]">): Promise<Metadata> {
  const empresa = await catalogoPorSlug((await params).empresa);
  if (!empresa) return { title: "Gimnasio no encontrado" };
  return {
    title: { absolute: `${empresa.nombre} · Tienda y planes` },
    description: `Compra suplementos, accesorios y planes de membresía de ${empresa.nombre} en línea.`,
  };
}

export default async function CatalogoEmpresaPage({ params }: PageProps<"/catalogo/[empresa]">) {
  const empresa = await catalogoPorSlug((await params).empresa);
  if (!empresa) notFound();
  // Libera el stock de pedidos vencidos antes de mostrar el catálogo (máx. cada 10 min)
  await mantenerEmpresa(empresa.id);

  const [config, sliders, productos, planes] = await runWithEmpresa(empresa.id, () =>
    Promise.all([
      prisma.configuracionWeb.findFirst({
        select: {
          logoUrl: true,
          yapeNumber: true,
          yapeTitular: true,
          yapeNombre: true,
          numeroCuenta: true,
          cuentaTitular: true,
          cciNumber: true,
        },
      }),
      prisma.sliderWeb.findMany({
        orderBy: { id: "asc" },
        select: { id: true, imagenUrl: true, titulo: true, descripcion: true, enlaceUrl: true, textoBoton: true },
      }),
      prisma.producto.findMany({
        where: { activo: true, stock: { gt: 0 }, nombre: { not: PRODUCTO_MEMBRESIA } },
        orderBy: { nombre: "asc" },
        select: {
          id: true,
          nombre: true,
          descripcion: true,
          imagenUrl: true,
          precio: true,
          stock: true,
          categoria: { select: { nombre: true } },
        },
      }),
      prisma.membresia.findMany({
        where: { estado: "DISPONIBLE", mostrarEnCatalogo: true },
        orderBy: { precio: "asc" },
        select: {
          id: true,
          nombre: true,
          descripcion: true,
          imagenUrl: true,
          precio: true,
          precioCuota: true,
          frecuenciaCobroDias: true,
          duracionDias: true,
          permiteCongelamiento: true,
        },
      }),
    ]),
  );

  const apariencia = await prismaBase.empresaApariencia.findUnique({ where: { empresaId: empresa.id } });
  return (
    <>
      <TemaEmpresa apariencia={apariencia} />
      <CatalogoView
        empresa={{ slug: empresa.slug, nombre: empresa.nombre, direccion: empresa.direccion, telefono: empresa.telefono }}
        pago={{
          logoUrl: config?.logoUrl ?? empresa.logoUrl ?? null,
          yapeNumber: config?.yapeNumber ?? null,
          yapeTitular: config?.yapeTitular ?? config?.yapeNombre ?? null,
          numeroCuenta: config?.numeroCuenta ?? null,
          cuentaTitular: config?.cuentaTitular ?? null,
          cciNumber: config?.cciNumber ?? null,
        }}
        sliders={sliders}
        productos={plain(productos).map((p) => ({
          id: p.id,
          nombre: p.nombre,
          descripcion: p.descripcion,
          imagenUrl: p.imagenUrl,
          precio: p.precio,
          // No se expone el stock real: solo lo necesario para limitar cantidades (máx. 20 por ítem).
          stock: Math.min(p.stock, 20),
          categoria: p.categoria?.nombre ?? null,
        }))}
        planes={plain(planes)}
      />
    </>
  );
}
