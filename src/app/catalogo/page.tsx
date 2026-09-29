import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { plain } from "@/lib/serialize";
import { PRODUCTO_MEMBRESIA } from "@/lib/constants";
import { CatalogoView } from "./catalogo-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "THE JUNGLE · Tienda y planes" },
  description: "Compra suplementos, accesorios y planes de membresía de The Jungle Gym en línea.",
};

export default async function CatalogoPage() {
  const [config, sliders, productos, planes] = await Promise.all([
    prisma.configuracionWeb.findFirst({
      orderBy: { id: "asc" },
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
  ]);

  return (
    <CatalogoView
      pago={{
        logoUrl: config?.logoUrl ?? null,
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
  );
}
