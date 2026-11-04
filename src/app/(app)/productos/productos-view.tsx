"use client";

import * as React from "react";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Boxes,
  FileSpreadsheet,
  FileText,
  History,
  MoreHorizontal,
  Package,
  PackageX,
  Pencil,
  Plus,
  SlidersHorizontal,
  Wallet,
} from "lucide-react";
import { setProductoActivo } from "@/actions/productos";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/misc";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PageHeader, StatCard } from "@/components/app/page-header";
import { DataTable, Segmented, type Column } from "@/components/app/data-table";
import { useAction } from "@/components/app/use-action";
import { exportExcel, exportPdf } from "@/components/app/export";
import { formatDate } from "@/lib/dates";
import { formatMoney, formatNumber } from "@/lib/utils";
import { ProductoDialog } from "./producto-dialog";
import { AjusteDialog } from "./ajuste-dialog";
import { CategoriasTab } from "./categorias-tab";
import { KardexTab } from "./kardex-tab";
import { stockTone, type CategoriaRow, type MovimientoRow, type ProductoPerms, type ProductoRow } from "./types";

type Filtro = "activos" | "inactivos" | "bajo" | "todos";

export function ProductosView({
  productos,
  categorias,
  movimientos,
  perms,
}: {
  productos: ProductoRow[];
  categorias: CategoriaRow[];
  movimientos: MovimientoRow[];
  perms: ProductoPerms;
}) {
  const [tab, setTab] = React.useState("inventario");
  const [filtro, setFiltro] = React.useState<Filtro>("activos");
  const [editing, setEditing] = React.useState<ProductoRow | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [ajuste, setAjuste] = React.useState<ProductoRow | null>(null);
  const [kardexProducto, setKardexProducto] = React.useState<number | "all">("all");
  const { exec } = useAction();

  const activos = productos.filter((p) => p.activo);
  const stats = {
    activos: activos.length,
    valor: activos.reduce((a, p) => a + p.precio * Math.max(0, p.stock), 0),
    unidades: activos.reduce((a, p) => a + Math.max(0, p.stock), 0),
    bajo: activos.filter((p) => p.stock > 0 && p.stock <= p.stockMinimo).length,
    sinStock: activos.filter((p) => p.stock <= 0).length,
  };

  const rows = React.useMemo(() => {
    switch (filtro) {
      case "activos":
        return productos.filter((p) => p.activo);
      case "inactivos":
        return productos.filter((p) => !p.activo);
      case "bajo":
        return productos.filter((p) => p.activo && p.stock <= p.stockMinimo);
      default:
        return productos;
    }
  }, [productos, filtro]);

  function toggleActivo(p: ProductoRow) {
    exec(() => setProductoActivo(p.id, !p.activo), {
      success: p.activo ? `${p.nombre} archivado` : `${p.nombre} reactivado`,
    });
  }

  function verMovimientos(p: ProductoRow) {
    setKardexProducto(p.id);
    setTab("kardex");
  }

  const columns: Column<ProductoRow>[] = [
    {
      key: "nombre",
      header: "Producto",
      sort: (p) => p.nombre.toLowerCase(),
      cell: (p) => (
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-white p-0.5 dark:bg-muted/20">
            {p.imagenUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.imagenUrl} alt="" className="size-full object-contain" loading="lazy" />
            ) : (
              <Package className="size-4 text-muted-foreground" />
            )}
          </div>
          <div className="min-w-0">
            <p className="max-w-64 truncate font-medium">{p.nombre}</p>
            {p.fechaVencimiento && <p className="text-xs text-muted-foreground">Vence {formatDate(p.fechaVencimiento)}</p>}
          </div>
        </div>
      ),
    },
    {
      key: "categoria",
      header: "Categoría",
      hideOnMobile: true,
      sort: (p) => p.categoria?.nombre ?? "",
      cell: (p) => (p.categoria ? <Badge tone="outline">{p.categoria.nombre}</Badge> : <span className="text-muted-foreground">—</span>),
    },
    {
      key: "precio",
      header: "Precio",
      align: "right",
      sort: (p) => p.precio,
      cell: (p) => <span className="tabular font-medium">{formatMoney(p.precio)}</span>,
    },
    {
      key: "stock",
      header: "Stock",
      align: "center",
      sort: (p) => p.stock,
      cell: (p) => {
        const tone = stockTone(p);
        return (
          <Badge tone={tone} dot className="tabular">
            {p.stock}
            {tone === "danger" ? " · Agotado" : tone === "warning" ? " · Bajo" : ""}
          </Badge>
        );
      },
    },
    {
      key: "minimo",
      header: "Mínimo",
      align: "center",
      hideOnMobile: true,
      sort: (p) => p.stockMinimo,
      cell: (p) => <span className="tabular text-muted-foreground">{p.stockMinimo}</span>,
    },
    {
      key: "estado",
      header: "Estado",
      hideOnMobile: true,
      cell: (p) => (
        <Badge tone={p.activo ? "success" : "muted"} dot>
          {p.activo ? "Activo" : "Archivado"}
        </Badge>
      ),
    },
    {
      key: "acciones",
      header: "",
      align: "right",
      cell: (p) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Acciones" onClick={(e) => e.stopPropagation()}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent onClick={(e) => e.stopPropagation()}>
            {perms.editar && (
              <DropdownMenuItem onSelect={() => setEditing(p)}>
                <Pencil /> Editar
              </DropdownMenuItem>
            )}
            {perms.ajustar && p.activo && (
              <DropdownMenuItem onSelect={() => setAjuste(p)}>
                <SlidersHorizontal /> Ajustar stock
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => verMovimientos(p)}>
              <History /> Ver movimientos
            </DropdownMenuItem>
            {perms.eliminar && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant={p.activo ? "destructive" : "default"} onSelect={() => toggleActivo(p)}>
                  {p.activo ? (
                    <>
                      <Archive /> Archivar
                    </>
                  ) : (
                    <>
                      <ArchiveRestore /> Reactivar
                    </>
                  )}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  function exportRows() {
    return rows.map((p) => ({
      Producto: p.nombre,
      Categoría: p.categoria?.nombre ?? "",
      Precio: p.precio,
      Stock: p.stock,
      "Stock mínimo": p.stockMinimo,
      "Valor stock": Math.round(p.precio * Math.max(0, p.stock) * 100) / 100,
      Vencimiento: p.fechaVencimiento ? formatDate(p.fechaVencimiento) : "",
      Estado: p.activo ? "Activo" : "Archivado",
    }));
  }

  return (
    <div className="grid gap-5">
      <PageHeader
        title="Productos e inventario"
        description="Catálogo de productos, control de stock y kardex de movimientos"
        actions={
          perms.crear && (
            <Button onClick={() => setCreating(true)}>
              <Plus /> Nuevo producto
            </Button>
          )
        }
      />

      <Tabs value={tab} onValueChange={setTab} className="grid gap-5">
        <TabsList className="w-fit">
          <TabsTrigger value="inventario">
            <Boxes /> Inventario
          </TabsTrigger>
          <TabsTrigger value="categorias">Categorías</TabsTrigger>
          <TabsTrigger value="kardex">
            <History /> Kardex
          </TabsTrigger>
        </TabsList>

        <TabsContent value="inventario" className="grid gap-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Productos activos" value={formatNumber(stats.activos)} icon={<Package />} hint={`${formatNumber(stats.unidades)} unidades en stock`} />
            <StatCard label="Valor del inventario" value={formatMoney(stats.valor)} icon={<Wallet />} tone="info" hint="Precio de venta × stock" />
            <StatCard label="Stock bajo" value={stats.bajo} icon={<AlertTriangle />} tone="warning" hint="En o por debajo del mínimo" />
            <StatCard label="Sin stock" value={stats.sinStock} icon={<PackageX />} tone="danger" hint="Productos agotados" />
          </div>

          <DataTable
            data={rows}
            columns={columns}
            rowKey={(p) => p.id}
            searchText={(p) => `${p.nombre} ${p.categoria?.nombre ?? ""} ${p.descripcion ?? ""}`}
            searchPlaceholder="Buscar producto o categoría…"
            initialSort={{ key: "nombre", dir: "asc" }}
            emptyTitle="No hay productos"
            emptyDescription={filtro === "activos" ? "Registra tu primer producto con el botón “Nuevo producto”." : undefined}
            onRowClick={perms.editar ? (p) => setEditing(p) : undefined}
            rowClassName={(p) => (!p.activo ? "opacity-60" : undefined)}
            toolbar={
              <>
                <Segmented
                  value={filtro}
                  onChange={setFiltro}
                  options={[
                    { value: "activos", label: "Activos", count: activos.length },
                    { value: "bajo", label: "Stock bajo", count: stats.bajo + stats.sinStock },
                    { value: "inactivos", label: "Archivados", count: productos.length - activos.length },
                    { value: "todos", label: "Todos" },
                  ]}
                />
                <Button variant="outline" size="sm" onClick={() => exportExcel("Inventario", exportRows(), "Inventario")}>
                  <FileSpreadsheet /> Excel
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    exportPdf(
                      "Inventario de productos",
                      ["Producto", "Categoría", "Precio", "Stock", "Mín.", "Valor", "Estado"],
                      rows.map((p) => [
                        p.nombre,
                        p.categoria?.nombre ?? "",
                        formatMoney(p.precio),
                        p.stock,
                        p.stockMinimo,
                        formatMoney(p.precio * Math.max(0, p.stock)),
                        p.activo ? "Activo" : "Archivado",
                      ]),
                    )
                  }
                >
                  <FileText /> PDF
                </Button>
              </>
            }
          />
        </TabsContent>

        <TabsContent value="categorias">
          <CategoriasTab categorias={categorias} perms={perms} />
        </TabsContent>

        <TabsContent value="kardex">
          <KardexTab
            movimientos={movimientos}
            productos={productos}
            productoId={kardexProducto}
            onProductoChange={setKardexProducto}
          />
        </TabsContent>
      </Tabs>

      <ProductoDialog
        open={creating || !!editing}
        producto={editing}
        categorias={categorias}
        onOpenChange={(o) => {
          if (!o) {
            setCreating(false);
            setEditing(null);
          }
        }}
      />
      <AjusteDialog producto={ajuste} onOpenChange={(o) => !o && setAjuste(null)} />
    </div>
  );
}
