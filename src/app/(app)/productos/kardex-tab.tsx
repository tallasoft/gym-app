"use client";

import * as React from "react";
import { FileSpreadsheet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { DataTable, Segmented, type Column } from "@/components/app/data-table";
import { exportExcel } from "@/components/app/export";
import { formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { TIPO_MOV_UI, type MovimientoRow, type ProductoRow, type TipoMovimiento } from "./types";

export function KardexTab({
  movimientos,
  productos,
  productoId,
  onProductoChange,
}: {
  movimientos: MovimientoRow[];
  productos: ProductoRow[];
  productoId: number | "all";
  onProductoChange: (id: number | "all") => void;
}) {
  const [tipo, setTipo] = React.useState<TipoMovimiento | "all">("all");

  const rows = movimientos.filter(
    (m) => (productoId === "all" || m.productoId === productoId) && (tipo === "all" || m.tipo === tipo),
  );

  const columns: Column<MovimientoRow>[] = [
    {
      key: "fecha",
      header: "Fecha",
      sort: (m) => new Date(m.fechaCreacion),
      cell: (m) => <span className="tabular text-muted-foreground">{formatDateTime(m.fechaCreacion)}</span>,
    },
    { key: "producto", header: "Producto", sort: (m) => m.producto.nombre, cell: (m) => <span className="font-medium">{m.producto.nombre}</span> },
    {
      key: "tipo",
      header: "Tipo",
      cell: (m) => (
        <Badge tone={TIPO_MOV_UI[m.tipo].tone} dot>
          {TIPO_MOV_UI[m.tipo].label}
        </Badge>
      ),
    },
    {
      key: "cantidad",
      header: "Cantidad",
      align: "right",
      cell: (m) => {
        const delta = m.stockNuevo - m.stockAnterior;
        return (
          <span className={cn("tabular font-medium", delta > 0 ? "text-success" : delta < 0 ? "text-destructive" : "text-muted-foreground")}>
            {m.tipo === "AJUSTE" ? `= ${m.cantidad}` : `${delta > 0 ? "+" : ""}${delta}`}
          </span>
        );
      },
    },
    {
      key: "stock",
      header: "Stock",
      align: "center",
      hideOnMobile: true,
      cell: (m) => (
        <span className="tabular text-muted-foreground">
          {m.stockAnterior} → <span className="font-medium text-foreground">{m.stockNuevo}</span>
        </span>
      ),
    },
    {
      key: "motivo",
      header: "Motivo / referencia",
      hideOnMobile: true,
      cell: (m) => (
        <div className="max-w-80 whitespace-normal">
          <p className="text-sm">{m.motivo ?? "—"}</p>
          {m.referencia && <p className="text-xs text-muted-foreground">{m.referencia}</p>}
        </div>
      ),
    },
  ];

  return (
    <DataTable
      data={rows}
      columns={columns}
      rowKey={(m) => m.id}
      searchText={(m) => `${m.producto.nombre} ${m.motivo ?? ""} ${m.referencia ?? ""}`}
      searchPlaceholder="Buscar en movimientos…"
      pageSize={20}
      initialSort={{ key: "fecha", dir: "desc" }}
      emptyTitle="Sin movimientos"
      emptyDescription="Se muestran los últimos 500 movimientos de inventario."
      toolbar={
        <>
          <NativeSelect
            value={String(productoId)}
            onChange={(e) => onProductoChange(e.target.value === "all" ? "all" : Number(e.target.value))}
            className="h-9 w-full sm:w-56"
            aria-label="Filtrar por producto"
          >
            <option value="all">Todos los productos</option>
            {productos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </NativeSelect>
          <Segmented
            value={tipo}
            onChange={setTipo}
            options={[
              { value: "all", label: "Todos" },
              { value: "ENTRADA", label: "Entradas" },
              { value: "SALIDA", label: "Salidas" },
              { value: "AJUSTE", label: "Ajustes" },
            ]}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              exportExcel(
                "Kardex",
                rows.map((m) => ({
                  Fecha: formatDateTime(m.fechaCreacion),
                  Producto: m.producto.nombre,
                  Tipo: TIPO_MOV_UI[m.tipo].label,
                  Cantidad: m.cantidad,
                  "Stock anterior": m.stockAnterior,
                  "Stock nuevo": m.stockNuevo,
                  Motivo: m.motivo ?? "",
                  Referencia: m.referencia ?? "",
                })),
                "Kardex",
              )
            }
          >
            <FileSpreadsheet /> Excel
          </Button>
        </>
      }
    />
  );
}
