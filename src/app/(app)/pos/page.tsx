import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { plain } from "@/lib/serialize";
import { PRODUCTO_MEMBRESIA } from "@/lib/constants";
import { getSesionActiva } from "@/server/caja";
import { PosView } from "./pos-view";

export const metadata = { title: "Punto de venta" };

export default async function PosPage() {
  const user = await requirePage("ventas:crear");

  const [productos, categorias, sesion] = await Promise.all([
    prisma.producto.findMany({
      where: { activo: true, NOT: { nombre: { startsWith: PRODUCTO_MEMBRESIA } } },
      select: {
        id: true,
        nombre: true,
        precio: true,
        stock: true,
        stockMinimo: true,
        imagenUrl: true,
        categoriaId: true,
        categoria: { select: { nombre: true } },
      },
      orderBy: { nombre: "asc" },
    }),
    prisma.categoriaProducto.findMany({
      where: { activo: true },
      select: { id: true, nombre: true },
      orderBy: { nombre: "asc" },
    }),
    getSesionActiva(),
  ]);

  return (
    <PosView
      productos={plain(productos)}
      categorias={categorias}
      caja={sesion ? { turno: sesion.turno, username: sesion.username } : null}
      puedeVerSocios={user.permisos.includes("socios:ver")}
      puedeOperarCaja={user.permisos.includes("caja:operar")}
    />
  );
}
