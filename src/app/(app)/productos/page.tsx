import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { plain } from "@/lib/serialize";
import { PRODUCTO_MEMBRESIA } from "@/lib/constants";
import type { Permission } from "@/lib/permissions";
import { ProductosView } from "./productos-view";

export const metadata = { title: "Productos e inventario" };

export default async function ProductosPage() {
  const user = await requirePage("productos:ver");
  const noMembresia = { NOT: { nombre: { startsWith: PRODUCTO_MEMBRESIA } } };

  const [productos, categorias, movimientos] = await Promise.all([
    prisma.producto.findMany({
      where: noMembresia,
      select: {
        id: true,
        nombre: true,
        descripcion: true,
        imagenUrl: true,
        precio: true,
        stock: true,
        stockMinimo: true,
        fechaVencimiento: true,
        activo: true,
        categoriaId: true,
        categoria: { select: { id: true, nombre: true, activo: true } },
        creadoPor: true,
        fechaCreacion: true,
      },
      orderBy: { nombre: "asc" },
    }),
    prisma.categoriaProducto.findMany({
      select: { id: true, nombre: true, activo: true, _count: { select: { productos: { where: { activo: true } } } } },
      orderBy: { nombre: "asc" },
    }),
    prisma.movimientoInventario.findMany({
      where: { producto: noMembresia },
      select: {
        id: true,
        productoId: true,
        tipo: true,
        cantidad: true,
        stockAnterior: true,
        stockNuevo: true,
        motivo: true,
        referencia: true,
        fechaCreacion: true,
        producto: { select: { nombre: true } },
      },
      orderBy: { id: "desc" },
      take: 500,
    }),
  ]);

  const has = (p: Permission) => user.permisos.includes(p);

  return (
    <ProductosView
      productos={plain(productos)}
      categorias={categorias}
      movimientos={movimientos}
      perms={{
        crear: has("productos:crear"),
        editar: has("productos:editar"),
        eliminar: has("productos:eliminar"),
        ajustar: has("inventario:editar") || has("productos:editar"),
      }}
    />
  );
}
